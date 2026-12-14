import { HttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { of, Subject } from 'rxjs';
import { WorkFlow } from '../../../model/workflow.model';
import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';
import { Configuration } from '../../../shared/configuration';
import { WorkflowJobUserComponent } from './workflow-job-user.component';

describe('Workflow job user', () => {
  it('preserves job fields and sends the optimistic lock when changing the owner', () => {
    const http = jasmine.createSpyObj<HttpClient>('HttpClient', ['put']);
    const job = {id: 42, timestamp: new Date(100), label: 'Job', note: '', financed: 'Project',
      parentId: 5, priority: 2, state: 'OPEN', ownerId: 1} as WorkFlow;
    http.put.and.returnValue(of({response: {status: 0, data: [{...job, ownerId: 2}]}}));
    const api = new ApiService(http, {proarcUrl: '/api'} as Configuration);
    api.setWorkflowJobUser(job, 2).subscribe(saved => expect(saved.ownerId).toBe(2));
    const [url, body] = http.put.calls.mostRecent().args;
    expect(url).toBe('/api/rest/v2/workflow');
    const params = new URLSearchParams(body.toString());
    expect(params.get('ownerId')).toBe('2');
    expect(params.get('timestamp')).toBe('100');
    expect(params.get('parentId')).toBe('5');
    expect(params.get('label')).toBe('Job');
    expect(params.get('state')).toBe('OPEN');
    http.put.and.returnValue(of({response: {status: -1, errorMessage: 'Stale timestamp'}}));
    api.setWorkflowJobUser(job, 2).subscribe({next: () => fail('Unexpected success'),
      error: error => expect(error.message).toBe('Stale timestamp')});
  });

  async function create(ownerId: number | null, permission = true) {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['getUsers', 'setWorkflowJobUser']);
    api.getUsers.and.returnValue(of([
      {userId: 1, name: 'zuser', forename: 'Zoe', surname: 'Smith'},
      {userId: 2, name: 'auser', forename: 'Anna', surname: 'Smith'}
    ] as any));
    await TestBed.configureTestingModule({imports: [WorkflowJobUserComponent, TranslateModule.forRoot()],
      providers: [{provide: ApiService, useValue: api},
        {provide: AuthService, useValue: {user: {wfCreateJobFunction: permission}}}]
    }).compileComponents();
    const fixture = TestBed.createComponent(WorkflowJobUserComponent);
    fixture.componentRef.setInput('job', {id: 42, timestamp: 100, ownerId});
    fixture.detectChanges();
    await fixture.whenStable();
    return {fixture, api, component: fixture.componentInstance};
  }

  it('loads real users, displays an empty assignment and does not assign anyone automatically', async () => {
    const {fixture, api, component} = await create(null);
    const select: HTMLSelectElement = fixture.nativeElement.querySelector('select');
    expect(Array.from(select.options).map(option => option.textContent.trim())).toEqual([
      'workflowGroups.unassigned', 'Anna Smith (auser)', 'Zoe Smith (zuser)'
    ]);
    expect(component.selectedUserId).toBeNull();
    component.change(null);
    expect(api.setWorkflowJobUser).not.toHaveBeenCalled();
  });

  it('restores the original owner after a failed save and blocks overlapping writes', async () => {
    const {fixture, api, component} = await create(1);
    const pending = new Subject<WorkFlow>();
    api.setWorkflowJobUser.and.returnValue(pending);
    component.selectedUserId = 2;
    component.change(2);
    component.change(2);
    expect(api.setWorkflowJobUser).toHaveBeenCalledTimes(1);
    pending.error(new Error('Offline'));
    fixture.detectChanges();
    expect(component.selectedUserId).toBe(1);
    expect(fixture.nativeElement.querySelector('[role=alert]')).not.toBeNull();
  });

  it('keeps the existing management permission', async () => {
    const {fixture, api, component} = await create(1, false);
    component.change(2);
    expect(fixture.nativeElement.querySelector('select').disabled).toBeTrue();
    expect(api.setWorkflowJobUser).not.toHaveBeenCalled();
  });
});
