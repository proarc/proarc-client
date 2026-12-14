import { OverlayContainer } from '@angular/cdk/overlay';
import { MatDialog } from '@angular/material/dialog';
import { UserSettings } from '../../../shared/user-settings';
import { EditWorkflowLabelDialogComponent } from '../../workflow-labels/edit-workflow-label-dialog.component';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { of, Subject, throwError } from 'rxjs';
import { WorkflowLabel } from '../../../model/workflow-label.model';
import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';
import { Configuration } from '../../../shared/configuration';
import { WorkflowJobLabelsComponent } from './workflow-job-labels.component';

const assigned: WorkflowLabel = {id: 1, timestamp: 100, label: 'Urgent', color: '#c0392b', hint: 'First'};
const available: WorkflowLabel = {id: 2, timestamp: 200, label: 'Fragile', color: '#ffff00'};

describe('Workflow job label API', () => {
  let http: jasmine.SpyObj<HttpClient>;
  let api: ApiService;

  beforeEach(() => {
    http = jasmine.createSpyObj<HttpClient>('HttpClient', ['get', 'post', 'delete']);
    for (const method of [http.get, http.post, http.delete]) {
      method.and.returnValue(of({response: {status: 0, data: [assigned]}}));
    }
    api = new ApiService(http, {proarcUrl: '/api'} as Configuration);
  });

  it('loads the labels for the requested job', () => {
    api.getWorkflowJobLabels(42).subscribe(items => expect(items).toEqual([assigned]));
    const [url, options] = http.get.calls.mostRecent().args;
    expect(url).toBe('/api/rest/v2/workflow/collaboration/jobs/labels');
    expect(options.params).toEqual({jobId: 42});
  });

  it('assigns a catalog label using form parameters', () => {
    api.addWorkflowJobLabel(42, 2).subscribe();
    const [url, body, options] = http.post.calls.mostRecent().args;
    const params = new URLSearchParams(body.toString());
    expect(url).toBe('/api/rest/v2/workflow/collaboration/jobs/labels');
    expect(params.get('jobId')).toBe('42');
    expect(params.get('labelId')).toBe('2');
    expect((options.headers as HttpHeaders).get('Content-Type')).toContain('application/x-www-form-urlencoded');
  });

  it('removes only the assignment rather than deleting the catalog label', () => {
    api.removeWorkflowJobLabel(42, 1).subscribe();
    const [url, options] = http.delete.calls.mostRecent().args;
    expect(url).toBe('/api/rest/v2/workflow/collaboration/jobs/labels');
    expect(options.params).toEqual({jobId: 42, labelId: 1});
  });

  it('reports assignment errors returned as HTTP 200', () => {
    http.post.and.returnValue(of({response: {status: -1, errorMessage: 'Permission denied'}}));
    api.addWorkflowJobLabel(42, 2).subscribe({
      next: () => fail('Application error must not be a successful assignment'),
      error: error => expect(error.message).toBe('Permission denied')
    });
  });
});

describe('Workflow job labels', () => {
  let api: jasmine.SpyObj<ApiService>;
  let auth: {user: {wfCreateJobFunction: boolean}};
  let dialog: jasmine.SpyObj<MatDialog>;

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['getWorkflowJobLabels', 'getWorkflowLabels', 'addWorkflowJobLabel', 'removeWorkflowJobLabel']);
    api.getWorkflowJobLabels.and.returnValue(of([assigned]));
    api.getWorkflowLabels.and.returnValue(of([assigned, available]));
    api.addWorkflowJobLabel.and.returnValue(of([assigned, available]));
    api.removeWorkflowJobLabel.and.returnValue(of([]));
    auth = {user: {wfCreateJobFunction: true}};
    dialog = jasmine.createSpyObj<MatDialog>('MatDialog', ['open']);
    dialog.open.and.returnValue({afterClosed: () => of(available)} as any);
    await TestBed.configureTestingModule({
      imports: [WorkflowJobLabelsComponent, TranslateModule.forRoot()],
      providers: [provideNoopAnimations(), provideRouter([]),
        {provide: ApiService, useValue: api}, {provide: AuthService, useValue: auth},
        {provide: MatDialog, useValue: dialog}, {provide: UserSettings, useValue: {appearance: 'fill'}}]
    }).compileComponents();
  });

  function create(): ComponentFixture<WorkflowJobLabelsComponent> {
    const fixture = TestBed.createComponent(WorkflowJobLabelsComponent);
    fixture.componentRef.setInput('jobId', 42);
    fixture.detectChanges();
    return fixture;
  }

  it('opens creation from the picker menu and assigns the saved label', async () => {
    const fixture = create();
    expect(fixture.nativeElement.querySelector('.create-label')).toBeNull();
    fixture.nativeElement.querySelector('.app-wf-lbl-add').click();
    fixture.detectChanges();
    await fixture.whenStable();
    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    expect(overlay.querySelector('a')).toBeNull();
    (overlay.querySelector('.create-label') as HTMLButtonElement).click();
    expect(dialog.open.calls.mostRecent().args[0]).toBe(EditWorkflowLabelDialogComponent);
    expect(dialog.open.calls.mostRecent().args[1]?.data).toBeNull();
    expect(api.addWorkflowJobLabel).toHaveBeenCalledOnceWith(42, available.id);
    expect(fixture.componentInstance.labels).toEqual([assigned, available]);
  });

  it('does not assign anything if creation is canceled', () => {
    dialog.open.and.returnValue({afterClosed: () => of(undefined)} as any);
    const component = create().componentInstance;
    component.createLabel();
    expect(api.addWorkflowJobLabel).not.toHaveBeenCalled();
    expect(component.creating).toBeFalse();
  });

  it('does not assign a created label to another job after navigation', () => {
    const result = new Subject<WorkflowLabel>();
    dialog.open.and.returnValue({afterClosed: () => result} as any);
    const fixture = create();
    fixture.componentInstance.createLabel();
    fixture.componentRef.setInput('jobId', 43);
    fixture.detectChanges();
    result.next(available);
    expect(api.addWorkflowJobLabel).not.toHaveBeenCalled();
    expect(fixture.componentInstance.creating).toBeFalse();
  });

  it('retains the new label in the catalog if assignment fails', () => {
    api.addWorkflowJobLabel.and.returnValue(throwError(() => new Error('Assignment failed')));
    const component = create().componentInstance;
    component.createLabel();
    expect(component.catalog).toContain(available);
    expect(component.labels).toEqual([assigned]);
    expect(component.saveError).toBe('Assignment failed');
  });

  it('renders persisted labels, including their color and hint', () => {
    const fixture = create();
    const chip = fixture.nativeElement.querySelector('.app-wf-lbl') as HTMLElement;
    expect(api.getWorkflowJobLabels).toHaveBeenCalledOnceWith(42);
    expect(chip.textContent).toContain(assigned.label);
    expect(chip.title).toBe(assigned.hint!);
    expect(chip.style.backgroundColor).toBe('rgb(192, 57, 43)');
  });

  it('opens the managed catalog and assigns a label by clicking its menu item', async () => {
    const fixture = create();
    fixture.nativeElement.querySelector('.app-wf-lbl-add').click();
    fixture.detectChanges();
    await fixture.whenStable();
    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    const options = Array.from(overlay.querySelectorAll('button'));
    expect(options.some(item => item.textContent?.includes(assigned.label))).toBeFalse();
    const option = options.find(item => item.textContent?.includes(available.label));
    expect(option).toBeTruthy();
    option!.click();
    fixture.detectChanges();
    expect(api.addWorkflowJobLabel).toHaveBeenCalledOnceWith(42, 2);
    expect(fixture.componentInstance.labels).toEqual([assigned, available]);
    expect(fixture.nativeElement.textContent).toContain(available.label);
  });

  it('removes a label assignment from the rendered chip', () => {
    const fixture = create();
    fixture.nativeElement.querySelector('.remove-label').click();
    fixture.detectChanges();
    expect(api.removeWorkflowJobLabel).toHaveBeenCalledOnceWith(42, 1);
    expect(fixture.nativeElement.querySelector('.app-wf-lbl')).toBeNull();
  });

  it('keeps existing labels and allows retry after a failed mutation', () => {
    api.removeWorkflowJobLabel.and.returnValue(throwError(() => new Error('Offline')));
    const fixture = create();
    fixture.componentInstance.change(assigned, false);
    fixture.detectChanges();
    expect(fixture.componentInstance.labels).toEqual([assigned]);
    expect(fixture.componentInstance.saving).toBeFalse();
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('Offline');
    api.removeWorkflowJobLabel.and.returnValue(of([]));
    fixture.componentInstance.change(assigned, false);
    expect(fixture.componentInstance.saveError).toBe('');
    expect(fixture.componentInstance.labels).toEqual([]);
  });

  it('shows chips without mutation controls for read-only users', () => {
    auth.user.wfCreateJobFunction = false;
    const fixture = create();
    expect(fixture.nativeElement.textContent).toContain(assigned.label);
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
    fixture.componentInstance.change(available, true);
    fixture.componentInstance.change(assigned, false);
    fixture.componentInstance.loadCatalog();
    fixture.componentInstance.createLabel();
    expect(dialog.open).not.toHaveBeenCalled();
    expect(api.addWorkflowJobLabel).not.toHaveBeenCalled();
    expect(api.removeWorkflowJobLabel).not.toHaveBeenCalled();
    expect(api.getWorkflowLabels).not.toHaveBeenCalled();
  });

  it('blocks duplicate assignments and overlapping mutations', () => {
    const pending = new Subject<WorkflowLabel[]>();
    api.addWorkflowJobLabel.and.returnValue(pending);
    const fixture = create();
    const component = fixture.componentInstance;
    component.change(assigned, true);
    expect(api.addWorkflowJobLabel).not.toHaveBeenCalled();
    component.change(available, true);
    component.change(available, true);
    component.change(assigned, false);
    expect(api.addWorkflowJobLabel).toHaveBeenCalledTimes(1);
    expect(api.removeWorkflowJobLabel).not.toHaveBeenCalled();
    expect(component.labels).toEqual([assigned]);
    pending.next([assigned, available]);
    expect(component.saving).toBeFalse();
    expect(component.labels).toEqual([assigned, available]);
  });

  it('cancels stale reads when the detail changes to another job', () => {
    const pending = new Subject<WorkflowLabel[]>();
    api.getWorkflowJobLabels.and.returnValues(pending, of([available]));
    const fixture = create();
    fixture.componentRef.setInput('jobId', 43);
    fixture.detectChanges();
    expect(pending.observed).toBeFalse();
    pending.next([assigned]);
    expect(fixture.componentInstance.labels).toEqual([available]);
    expect(api.getWorkflowJobLabels).toHaveBeenCalledWith(43);
  });

  it('cancels stale mutations when the detail changes to another job', () => {
    const pending = new Subject<WorkflowLabel[]>();
    api.addWorkflowJobLabel.and.returnValue(pending);
    const fixture = create();
    fixture.componentInstance.change(available, true);
    api.getWorkflowJobLabels.and.returnValue(of([]));
    fixture.componentRef.setInput('jobId', 43);
    fixture.detectChanges();
    pending.next([assigned, available]);
    expect(pending.observed).toBeFalse();
    expect(fixture.componentInstance.labels).toEqual([]);
    expect(fixture.componentInstance.saving).toBeFalse();
  });

  it('retries failed initial loading without enabling premature edits', () => {
    api.getWorkflowJobLabels.and.returnValue(throwError(() => new Error('Load failed')));
    const fixture = create();
    fixture.componentInstance.change(available, true);
    expect(api.addWorkflowJobLabel).not.toHaveBeenCalled();
    expect(fixture.componentInstance.loading).toBeFalse();
    api.getWorkflowJobLabels.and.returnValue(of([assigned]));
    fixture.componentInstance.load();
    expect(fixture.componentInstance.loadError).toBe('');
    expect(fixture.componentInstance.labels).toEqual([assigned]);
  });

  it('uses readable foregrounds for bright, dark and missing colors', () => {
    const component = create().componentInstance;
    expect(component.foreground({...assigned, color: '#ffffff'})).toBe('#000000');
    expect(component.foreground({...assigned, color: '#000000'})).toBe('#ffffff');
    expect(component.foreground({...assigned, color: undefined})).toBe('#000000');
  });
});
