import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { MatSelectHarness } from '@angular/material/select/testing';
import { HttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { of, Subject } from 'rxjs';
import { Task } from '../../../model/workflow.model';
import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';
import { Configuration } from '../../../shared/configuration';
import { WorkflowJobUserComponent } from './workflow-job-user.component';

describe('Workflow task user', () => {
  it('sends the task ID and the optimistic lock when changing the assignee', () => {
    const http = jasmine.createSpyObj<HttpClient>('HttpClient', ['put']);
    const task = {id: 42, timestamp: 100, ownerId: 9, assigneeUserId: 1} as Task;
    http.put.and.returnValue(of({response: {status: 0, data: [{...task, assigneeUserId: 2}]}}));
    const api = new ApiService(http, {proarcUrl: '/api'} as Configuration);
    api.setWorkflowTaskUser(task, 2).subscribe(saved => { expect(saved.assigneeUserId).toBe(2); expect(saved.ownerId).toBe(9); });
    const [url, body] = http.put.calls.mostRecent().args;
    expect(url).toBe('/api/rest/v2/workflow/collaboration/tasks/user');
    const params = new URLSearchParams(body.toString());
    expect(params.get('userId')).toBe('2');
    expect(params.get('timestamp')).toBe('100');
    expect(params.get('taskId')).toBe('42');
    http.put.and.returnValue(of({response: {status: -1, errorMessage: 'Stale timestamp'}}));
    api.setWorkflowTaskUser(task, 2).subscribe({next: () => fail('Unexpected success'),
      error: error => expect(error.message).toBe('Stale timestamp')});
  });

  async function create(assigneeUserId: number | null, permission = true) {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['getUsers', 'setWorkflowTaskUser']);
    api.getUsers.and.returnValue(of([
      {userId: 1, name: 'zuser', forename: 'Zoe', surname: 'Smith'},
      {userId: 2, name: 'auser', forename: 'Anna', surname: 'Smith'}
    ] as any));
    await TestBed.configureTestingModule({imports: [WorkflowJobUserComponent, TranslateModule.forRoot()],
      providers: [{provide: ApiService, useValue: api},
        {provide: AuthService, useValue: {user: {wfCreateJobFunction: permission}}}]
    }).compileComponents();
    const fixture = TestBed.createComponent(WorkflowJobUserComponent);
    fixture.componentRef.setInput('task', {id: 42, timestamp: 100, ownerId: 9, assigneeUserId});
    fixture.detectChanges();
    await fixture.whenStable();
    return {fixture, api, component: fixture.componentInstance};
  }

  it('loads real users, displays an empty assignment and does not assign anyone automatically', async () => {
    const {fixture, api, component} = await create(null);
    const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSelectHarness);
    await select.open();
    expect(await Promise.all((await select.getOptions()).map(option => option.getText()))).toEqual([
      'workflowGroups.unassigned', 'Anna Smith (auser)', 'Zoe Smith (zuser)'
    ]);
    expect(component.selectedUserId).toBeNull();
    component.change(null);
    expect(api.setWorkflowTaskUser).not.toHaveBeenCalled();
  });

  it('restores the original assignee after a failed save and blocks overlapping writes', async () => {
    const {fixture, api, component} = await create(1);
    const pending = new Subject<Task>();
    api.setWorkflowTaskUser.and.returnValue(pending);
    component.selectedUserId = 2;
    component.change(2);
    component.change(2);
    expect(api.setWorkflowTaskUser).toHaveBeenCalledTimes(1);
    pending.error(new Error('Offline'));
    fixture.detectChanges();
    expect(component.selectedUserId).toBe(1);
    expect(fixture.nativeElement.querySelector('[role=alert]')).not.toBeNull();
  });

  it('keeps the existing management permission', async () => {
    const {fixture, api, component} = await create(1, false);
    component.change(2);
    const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSelectHarness);
    expect(await select.isDisabled()).toBeTrue();
    expect(api.setWorkflowTaskUser).not.toHaveBeenCalled();
  });
  it('saves a selection from the combobox and allows clearing it', async () => {
    const {fixture, api, component} = await create(1);
    api.setWorkflowTaskUser.and.callFake((task: Task, id: number | null) => of({...task, assigneeUserId: id, timestamp: 200}));
    component.assigned.subscribe(saved => fixture.componentRef.setInput('task', saved));
    const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSelectHarness);
    await select.clickOptions({text: 'Anna Smith (auser)'});
    expect(api.setWorkflowTaskUser).toHaveBeenCalledWith(jasmine.objectContaining({id: 42, timestamp: 100}), 2);
    await select.clickOptions({text: 'workflowGroups.unassigned'});
    expect(api.setWorkflowTaskUser).toHaveBeenCalledWith(jasmine.objectContaining({id: 42, timestamp: 200}), null);
  });

});
