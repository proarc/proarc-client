import { HttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { of, Subject } from 'rxjs';
import { WorkFlow } from '../../../model/workflow.model';
import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';
import { Configuration } from '../../../shared/configuration';
import { WorkflowJobMilestoneComponent } from './workflow-job-milestone.component';
import { JobComponent } from './job.component';

describe('Workflow milestone assignment API', () => {
  it('updates parent job fields without losing task projections absent from the assignment response', () => {
    const host = {job: {id: 42, label: 'Old', groupId: 1, milestoneId: 7, taskLabel: 'Scanning', timestamp: new Date(100)} as WorkFlow};
    const saved = {id: 42, label: 'Current', groupId: 2, milestoneId: 8, timestamp: new Date(200)} as WorkFlow;
    JobComponent.prototype.milestoneAssigned.call(host as any, saved);
    expect(host.job.milestoneId).toBe(8);
    expect(host.job.timestamp).toEqual(new Date(200));
    expect(host.job.groupId).toBe(2);
    expect(host.job.label).toBe('Current');
    expect(host.job.taskLabel).toBe('Scanning');
  });
  it('uses the job timestamp, replaces the sole milestone and clears it with DELETE', () => {
    const http = jasmine.createSpyObj<HttpClient>('HttpClient', ['get', 'put', 'delete']);
    const api = new ApiService(http, {proarcUrl: '/api'} as Configuration);
    http.put.and.returnValue(of({response: {status: 0, data: [{id: 42, milestoneId: 7, timestamp: 200}]}}));
    http.delete.and.returnValue(of({response: {status: 0, data: [{id: 42, milestoneId: null, timestamp: 300}]}}));
    api.setWorkflowJobMilestone({id: 42, timestamp: new Date(100)}, 7).subscribe(saved => expect(Number(saved.timestamp)).toBe(200));
    const [url, body] = http.put.calls.mostRecent().args;
    expect(url).toBe('/api/rest/v2/workflow/collaboration/jobs/milestone');
    expect(new URLSearchParams(body.toString()).get('timestamp')).toBe('100');
    expect(new URLSearchParams(body.toString()).get('milestoneId')).toBe('7');
    api.setWorkflowJobMilestone({id: 42, timestamp: 200}, null).subscribe(saved => expect(saved.milestoneId).toBeNull());
    expect(http.delete.calls.mostRecent().args[1].params).toEqual({jobId: 42, timestamp: 200});
    http.put.and.returnValue(of({response: {status: -1, errorMessage: 'Stale timestamp'}}));
    api.setWorkflowJobMilestone({id: 42, timestamp: 200}, 7).subscribe({next: () => fail('Unexpected success'), error: error => expect(error.message).toBe('Stale timestamp')});
    http.put.and.returnValue(of({response: {status: 0, data: [{id: 43, milestoneId: 7, timestamp: 201}]}}));
    api.setWorkflowJobMilestone({id: 42, timestamp: 200}, 7).subscribe({next: () => fail('Wrong job accepted'), error: error => expect(error).toBeTruthy()});
  });

  it('reads both directions and distinguishes no milestone from an application failure', () => {
    const http = jasmine.createSpyObj<HttpClient>('HttpClient', ['get']);
    const api = new ApiService(http, {proarcUrl: '/api'} as Configuration);
    http.get.and.returnValue(of({response: {status: 0, data: []}}));
    api.getWorkflowJobMilestone(42).subscribe(items => expect(items).toEqual([]));
    expect(http.get.calls.mostRecent().args[1].params).toEqual({jobId: 42});
    api.getWorkflowMilestoneJobs(7).subscribe(items => expect(items).toEqual([]));
    expect(http.get.calls.mostRecent().args[0]).toContain('/milestones/jobs');
    expect(http.get.calls.mostRecent().args[1].params).toEqual({milestoneId: 7});
    http.get.and.returnValue(of({response: {status: -1, errorMessage: 'Not found'}}));
    api.getWorkflowJobMilestone(42).subscribe({next: () => fail('Unexpected success'), error: error => expect(error.message).toBe('Not found')});
  });
});

describe('Workflow job milestone selector', () => {
  let api: jasmine.SpyObj<ApiService>;
  let auth: {user: {wfCreateJobFunction: boolean}};
  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['getWorkflowMilestones', 'setWorkflowJobMilestone', 'getWorkflowJobDetail']);
    api.getWorkflowMilestones.and.returnValue(of([{id: 7, timestamp: 900, label: 'Release', hint: 'Digitization deadline', dueDate: '2027-01-31'}, {id: 8, timestamp: 901, label: 'Archive'}]));
    auth = {user: {wfCreateJobFunction: true}};
    await TestBed.configureTestingModule({imports: [WorkflowJobMilestoneComponent, TranslateModule.forRoot()],
      providers: [{provide: ApiService, useValue: api}, {provide: AuthService, useValue: auth}]}).compileComponents();
  });
  function create(id: number | null = 7) {
    const fixture = TestBed.createComponent(WorkflowJobMilestoneComponent);
    fixture.componentRef.setInput('job', {id: 42, timestamp: 100, milestoneId: id});
    fixture.detectChanges();
    return fixture;
  }
  it('shows the description and deadline in the field hint for read-only users', async () => {
    auth.user.wfCreateJobFunction = false;
    const fixture = create();
    await fixture.whenStable();
    const select: HTMLSelectElement = fixture.nativeElement.querySelector('select');
    expect(select.multiple).toBeFalse();
    expect(select.disabled).toBeTrue();
    const hint = fixture.nativeElement.querySelector('.milestone-field').title;
    expect(hint).toBe('Digitization deadline\nworkflowMilestones.dueDate: 2027-01-31');
    expect(select.getAttribute('aria-description')).toBe(hint);
    expect(fixture.nativeElement.textContent).not.toContain('2027-01-31');
    expect(fixture.nativeElement.querySelector('a')).toBeNull();
    fixture.componentInstance.change(8);
    expect(api.setWorkflowJobMilestone).not.toHaveBeenCalled();
  });
  it('blocks overlapping writes, retains the old value on conflict and reloads the job explicitly', () => {
    const pending = new Subject<WorkFlow>();
    api.setWorkflowJobMilestone.and.returnValue(pending);
    const fixture = create();
    const component = fixture.componentInstance;
    spyOn(component.assigned, 'emit');
    component.change(8);
    component.change(null);
    expect(api.setWorkflowJobMilestone).toHaveBeenCalledTimes(1);
    pending.error(new Error('Stale timestamp'));
    fixture.detectChanges();
    expect(component.selectedMilestoneId).toBe(7);
    expect(component.assigned.emit).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('Stale timestamp');
    const fresh = {...component.job, timestamp: new Date(300), milestoneId: 8};
    api.getWorkflowJobDetail.and.returnValue(of(fresh));
    component.reloadJob();
    expect(component.assigned.emit).toHaveBeenCalledOnceWith(fresh);
    expect(component.selectedMilestoneId).toBe(8);
  });
  it('emits the server timestamp after clearing the milestone', () => {
    const fixture = create();
    const component = fixture.componentInstance;
    const saved: WorkFlow = {...component.job, milestoneId: null, timestamp: new Date(200)};
    api.setWorkflowJobMilestone.and.returnValue(of(saved));
    spyOn(component.assigned, 'emit');
    component.change(null);
    expect(component.assigned.emit).toHaveBeenCalledOnceWith(saved);
    expect(component.selectedMilestoneId).toBeNull();
  });
  it('discards late results after switching to another job', () => {
    const pending = new Subject<WorkFlow>();
    api.setWorkflowJobMilestone.and.returnValue(pending);
    const fixture = create();
    spyOn(fixture.componentInstance.assigned, 'emit');
    fixture.componentInstance.change(8);
    fixture.componentRef.setInput('job', {id: 43, timestamp: 200, milestoneId: null});
    fixture.detectChanges();
    pending.next({id: 42, timestamp: new Date(300), milestoneId: 8} as WorkFlow);
    expect(fixture.componentInstance.assigned.emit).not.toHaveBeenCalled();
    expect(fixture.componentInstance.selectedMilestoneId).toBeNull();
  });
});
