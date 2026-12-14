import { HttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { of, Subject } from 'rxjs';
import { WorkFlow } from '../../../model/workflow.model';
import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';
import { Configuration } from '../../../shared/configuration';
import { WorkflowJobGroupComponent } from './workflow-job-group.component';

describe('Workflow job group API', () => {
  it('uses the optimistic lock for assigning and clearing a single group and rejects server errors', () => {
    const http = jasmine.createSpyObj<HttpClient>('HttpClient', ['put', 'delete']);
    const job = {id: 42, timestamp: new Date(100), groupId: null} as WorkFlow;
    http.put.and.returnValue(of({response: {status: 0, data: [{...job, groupId: 7}]}}));
    http.delete.and.returnValue(of({response: {status: 0, data: [job]}}));
    const api = new ApiService(http, {proarcUrl: '/api'} as Configuration);
    api.setWorkflowJobGroup(job, 7).subscribe(saved => expect(saved.groupId).toBe(7));
    const [url, body] = http.put.calls.mostRecent().args;
    expect(url).toBe('/api/rest/v2/workflow/collaboration/jobs/group');
    const params = new URLSearchParams(body.toString());
    expect(params.get('jobId')).toBe('42');
    expect(params.get('groupId')).toBe('7');
    expect(params.get('timestamp')).toBe('100');
    api.setWorkflowJobGroup(job, null).subscribe(saved => expect(saved.groupId).toBeNull());
    expect(http.delete.calls.mostRecent().args[1].params).toEqual({jobId: 42, timestamp: 100});
    http.put.and.returnValue(of({response: {status: -1, errorMessage: 'Stale timestamp'}}));
    api.setWorkflowJobGroup(job, 7).subscribe({next: () => fail('Unexpected success'), error: error => expect(error.message).toBe('Stale timestamp')});
  });
});

describe('Workflow job group selector', () => {
  let api: jasmine.SpyObj<ApiService>;
  let auth: {user: {wfCreateJobFunction: boolean}};

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['getWorkflowGroups', 'setWorkflowJobGroup']);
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

  function create(groupId: number | null = null) {
    const fixture = TestBed.createComponent(WorkflowJobGroupComponent);
    fixture.componentRef.setInput('job', {id: 42, timestamp: 100, groupId});
    fixture.detectChanges();
    return fixture;
  }

  it('offers no group or one group from a catalog sorted by name', async () => {
    const fixture = create();
    await fixture.whenStable();
    const select: HTMLSelectElement = fixture.nativeElement.querySelector('select');
    expect(select.multiple).toBeFalse();
    expect(Array.from(select.options).map(option => option.textContent.trim())).toEqual([
      'workflowGroups.unassigned', 'Archiváři', 'Čtenáři', 'Žáci'
    ]);
    expect(fixture.componentInstance.selectedGroupId).toBeNull();
  });

  it('blocks overlapping writes and restores the previous selection when a save fails', () => {
    const pending = new Subject<WorkFlow>();
    api.setWorkflowJobGroup.and.returnValue(pending);
    const fixture = create(1);
    const component = fixture.componentInstance;
    spyOn(component.assigned, 'emit');
    component.selectedGroupId = 2;
    component.change(2);
    component.change(3);
    expect(api.setWorkflowJobGroup).toHaveBeenCalledTimes(1);
    pending.error(new Error('Offline'));
    fixture.detectChanges();
    expect(component.selectedGroupId).toBe(1);
    expect(component.assigned.emit).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('[role=alert]')).not.toBeNull();
  });

  it('emits the saved group and new timestamp, including clearing the assignment', () => {
    const fixture = create(1);
    const component = fixture.componentInstance;
    const saved: WorkFlow = {...component.job, groupId: null, timestamp: new Date(200)};
    api.setWorkflowJobGroup.and.returnValue(of(saved));
    spyOn(component.assigned, 'emit');
    component.change(null);
    expect(api.setWorkflowJobGroup).toHaveBeenCalledWith(component.job, null);
    expect(component.assigned.emit).toHaveBeenCalledOnceWith(saved);
  });

  it('prevents users without workflow management permission from changing the group', async () => {
    auth.user.wfCreateJobFunction = false;
    const fixture = create();
    await fixture.whenStable();
    fixture.componentInstance.change(1);
    expect(fixture.nativeElement.querySelector('select').disabled).toBeTrue();
    expect(api.setWorkflowJobGroup).not.toHaveBeenCalled();
  });
});
