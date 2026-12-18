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
import { WorkflowJobGroupComponent } from './workflow-job-group.component';

describe('Workflow task group API', () => {
  it('uses the optimistic lock for assigning and clearing a single group and rejects server errors', () => {
    const http = jasmine.createSpyObj<HttpClient>('HttpClient', ['put']);
    const task = {id: 42, timestamp: 100, ownerId: 9, assigneeUserId: 3, assigneeGroupId: null} as Task;
    http.put.and.returnValue(of({response: {status: 0, data: [{...task, assigneeGroupId: 7}]}}));
    const api = new ApiService(http, {proarcUrl: '/api'} as Configuration);
    api.setWorkflowTaskGroup(task, 7).subscribe(saved => { expect(saved.assigneeGroupId).toBe(7); expect(saved.ownerId).toBe(9); expect(saved.assigneeUserId).toBe(3); });
    const [url, body] = http.put.calls.mostRecent().args;
    expect(url).toBe('/api/rest/v2/workflow/collaboration/tasks/group');
    const params = new URLSearchParams(body.toString());
    expect(params.get('taskId')).toBe('42');
    expect(params.get('groupId')).toBe('7');
    expect(params.get('timestamp')).toBe('100');
    http.put.and.returnValue(of({response: {status: 0, data: [task]}}));
    api.setWorkflowTaskGroup(task, null).subscribe(saved => expect(saved.assigneeGroupId).toBeNull());
    const clearParams = new URLSearchParams(http.put.calls.mostRecent().args[1].toString());
    expect(clearParams.has('groupId')).toBeFalse();
    expect(clearParams.get('taskId')).toBe('42');
    http.put.and.returnValue(of({response: {status: -1, errorMessage: 'Stale timestamp'}}));
    api.setWorkflowTaskGroup(task, 7).subscribe({next: () => fail('Unexpected success'), error: error => expect(error.message).toBe('Stale timestamp')});
  });
});

describe('Workflow task group selector', () => {
  let api: jasmine.SpyObj<ApiService>;
  let auth: {user: {wfCreateJobFunction: boolean}};

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['getWorkflowGroups', 'setWorkflowTaskGroup']);
    api.getWorkflowGroups.and.returnValue(of([
      {id: 1, timestamp: 1, label: 'Žáci'},
      {id: 2, timestamp: 1, label: 'Archiváři'},
      {id: 3, timestamp: 1, label: 'Čtenáři'}
    ]));
    auth = {user: {wfCreateJobFunction: true}};
    await TestBed.configureTestingModule({
      imports: [WorkflowJobGroupComponent, TranslateModule.forRoot()],
      providers: [{provide: ApiService, useValue: api}, {provide: AuthService, useValue: auth}]
    }).compileComponents();
  });

  function create(assigneeGroupId: number | null = null) {
    const fixture = TestBed.createComponent(WorkflowJobGroupComponent);
    fixture.componentRef.setInput('task', {id: 42, timestamp: 100, assigneeGroupId});
    fixture.detectChanges();
    return fixture;
  }

  it('offers no group or one group from a catalog sorted by name', async () => {
    const fixture = create();
    await fixture.whenStable();
    const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSelectHarness);
    await select.open();
    expect(await select.isMultiple()).toBeFalse();
    expect(await Promise.all((await select.getOptions()).map(option => option.getText()))).toEqual([
      'workflowGroups.unassigned', 'Archiváři', 'Čtenáři', 'Žáci'
    ]);
    expect(fixture.componentInstance.selectedGroupId).toBeNull();
  });

  it('blocks overlapping writes and restores the previous selection when a save fails', () => {
    const pending = new Subject<Task>();
    api.setWorkflowTaskGroup.and.returnValue(pending);
    const fixture = create(1);
    const component = fixture.componentInstance;
    spyOn(component.assigned, 'emit');
    component.selectedGroupId = 2;
    component.change(2);
    component.change(3);
    expect(api.setWorkflowTaskGroup).toHaveBeenCalledTimes(1);
    pending.error(new Error('Offline'));
    fixture.detectChanges();
    expect(component.selectedGroupId).toBe(1);
    expect(component.assigned.emit).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('[role=alert]')).not.toBeNull();
  });

  it('emits the saved group and new timestamp, including clearing the assignment', () => {
    const fixture = create(1);
    const component = fixture.componentInstance;
    const saved: Task = {...component.task, assigneeGroupId: null, timestamp: 200};
    api.setWorkflowTaskGroup.and.returnValue(of(saved));
    spyOn(component.assigned, 'emit');
    component.change(null);
    expect(api.setWorkflowTaskGroup).toHaveBeenCalledWith(component.task, null);
    expect(component.assigned.emit).toHaveBeenCalledOnceWith(saved);
  });

  it('prevents users without workflow management permission from changing the group', async () => {
    auth.user.wfCreateJobFunction = false;
    const fixture = create();
    await fixture.whenStable();
    fixture.componentInstance.change(1);
    const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSelectHarness);
    expect(await select.isDisabled()).toBeTrue();
    expect(api.setWorkflowTaskGroup).not.toHaveBeenCalled();
  });
  it('saves a selection from the combobox and allows clearing it', async () => {
    const fixture = create(1);
    const component = fixture.componentInstance;
    await fixture.whenStable();
    api.setWorkflowTaskGroup.and.callFake((task: Task, id: number | null) => of({...task, assigneeGroupId: id, timestamp: 200}));
    component.assigned.subscribe(saved => fixture.componentRef.setInput('task', saved));
    const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSelectHarness);
    await select.clickOptions({text: 'Archiváři'});
    expect(api.setWorkflowTaskGroup).toHaveBeenCalledWith(jasmine.objectContaining({id: 42, timestamp: 100}), 2);
    await select.clickOptions({text: 'workflowGroups.unassigned'});
    expect(api.setWorkflowTaskGroup).toHaveBeenCalledWith(jasmine.objectContaining({id: 42, timestamp: 200}), null);
  });

});
