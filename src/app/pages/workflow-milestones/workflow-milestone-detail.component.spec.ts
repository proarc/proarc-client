import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { of, Subject, throwError } from 'rxjs';
import { WorkflowMilestoneJob } from '../../model/workflow-milestone.model';
import { ApiService } from '../../services/api.service';
import { UIService } from '../../services/ui.service';
import { WorkflowMilestoneDetailComponent } from './workflow-milestone-detail.component';

describe('Workflow milestone side panel', () => {
  let api: jasmine.SpyObj<ApiService>;
  let ui: jasmine.SpyObj<UIService>;
  const milestone = {id: 7, label: 'Release', hint: 'Description', dueDate: '2027-01-31', timestamp: 900};
  const job: WorkflowMilestoneJob = {id: 42, label: 'Book', state: 'OPEN', priority: 1, milestoneId: 7, timestamp: 100};
  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['getWorkflowMilestoneJobs', 'setWorkflowJobMilestone']);
    api.getWorkflowMilestoneJobs.and.returnValue(of([job]));
    ui = jasmine.createSpyObj<UIService>('UIService', ['showInfoSnackBar', 'showErrorDialogFromString']);
    await TestBed.configureTestingModule({imports: [WorkflowMilestoneDetailComponent, TranslateModule.forRoot()],
      providers: [provideNoopAnimations(), provideRouter([]), {provide: ApiService, useValue: api},
        {provide: UIService, useValue: ui}]}).compileComponents();
  });
  function create(canManage = true) {
    const fixture = TestBed.createComponent(WorkflowMilestoneDetailComponent);
    fixture.componentRef.setInput('milestone', milestone);
    fixture.componentRef.setInput('canManage', canManage);
    fixture.detectChanges();
    return fixture;
  }
  it('renders the selected milestone and job links for read-only users', () => {
    const fixture = create(false);
    expect(api.getWorkflowMilestoneJobs).toHaveBeenCalledOnceWith(7);
    expect(fixture.nativeElement.textContent).toContain('Release');
    expect(fixture.nativeElement.textContent).toContain('Description');
    expect(fixture.nativeElement.textContent).toContain('2027-01-31');
    expect(fixture.nativeElement.querySelector('td a').getAttribute('href')).toBe('/workflow2/42');
    expect(fixture.nativeElement.querySelectorAll('td button').length).toBe(0);
    fixture.componentInstance.removeJob(job);
    expect(api.setWorkflowJobMilestone).not.toHaveBeenCalled();
  });
  it('shows an empty state and allows retry after a load error', () => {
    api.getWorkflowMilestoneJobs.and.returnValue(throwError(() => new Error('Offline')));
    const fixture = create();
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('Offline');
    api.getWorkflowMilestoneJobs.and.returnValue(of([]));
    fixture.componentInstance.load();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('workflowMilestones.noJobs');
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeNull();
  });
  it('uses the job timestamp, blocks duplicate writes and preserves the list on conflict', () => {
    const pending = new Subject<any>();
    api.setWorkflowJobMilestone.and.returnValue(pending);
    const fixture = create();
    spyOn(fixture.componentInstance.busyChange, 'emit');
    fixture.componentInstance.removeJob(job);
    fixture.componentInstance.removeJob(job);
    expect(api.setWorkflowJobMilestone).toHaveBeenCalledOnceWith(job, null);
    expect(fixture.componentInstance.busyChange.emit).toHaveBeenCalledWith(true);
    pending.error(new Error('Stale timestamp'));
    fixture.detectChanges();
    expect(fixture.componentInstance.jobs).toEqual([job]);
    expect(fixture.componentInstance.saving).toBeFalse();
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('Stale timestamp');
    expect(fixture.componentInstance.busyChange.emit).toHaveBeenCalledWith(false);
    api.setWorkflowJobMilestone.and.returnValue(of({...job, milestoneId: null, timestamp: 200} as any));
    fixture.componentInstance.removeJob(job);
    expect(fixture.componentInstance.jobs).toEqual([]);
  });
  it('discards late results when selecting another milestone', () => {
    const late = new Subject<WorkflowMilestoneJob[]>();
    api.getWorkflowMilestoneJobs.and.returnValue(late);
    const fixture = create();
    api.getWorkflowMilestoneJobs.and.returnValue(of([]));
    fixture.componentRef.setInput('milestone', {...milestone, id: 8, label: 'Other'});
    fixture.detectChanges();
    late.next([job]);
    late.complete();
    expect(fixture.componentInstance.milestone.id).toBe(8);
    expect(fixture.componentInstance.jobs).toEqual([]);
    expect(fixture.nativeElement.textContent).not.toContain('Book');
  });
  it('blocks changes and refresh while the parent is deleting or reloading', () => {
    const fixture = create();
    fixture.componentRef.setInput('blocked', true);
    fixture.detectChanges();
    fixture.componentInstance.removeJob(job);
    fixture.componentInstance.load();
    expect(api.setWorkflowJobMilestone).not.toHaveBeenCalled();
    expect(api.getWorkflowMilestoneJobs).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.querySelector('td button').disabled).toBeTrue();
  });
});
