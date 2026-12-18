import { HttpClient, HttpHeaders } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { NgForm } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { of, Subject, throwError } from 'rxjs';
import { WorkflowMilestone } from '../../model/workflow-milestone.model';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { UIService } from '../../services/ui.service';
import { Configuration } from '../../shared/configuration';
import { UserSettings } from '../../shared/user-settings';
import { WorkflowMilestonesComponent } from './workflow-milestones.component';
import { EditWorkflowMilestoneDialogComponent } from './edit-workflow-milestone-dialog.component';
import { WorkflowMilestoneDetailComponent } from './workflow-milestone-detail.component';

const label: WorkflowMilestone = {id: 7, timestamp: 123456789, label: 'Skenování', hint: 'Popis', dueDate: '2027-01-31'};

describe('Workflow milestone API', () => {
  let http: jasmine.SpyObj<HttpClient>;
  let api: ApiService;

  beforeEach(() => {
    http = jasmine.createSpyObj<HttpClient>('HttpClient', ['get', 'post', 'put', 'delete']);
    for (const method of [http.get, http.post, http.put, http.delete]) {
      method.and.returnValue(of({response: {status: 0, data: [label]}}));
    }
    api = new ApiService(http, {proarcUrl: '/api'} as Configuration);
  });

  it('reads milestones from the collaboration endpoint', () => {
    api.getWorkflowMilestones().subscribe(items => expect(items).toEqual([label]));
    expect(http.get.calls.mostRecent().args[0]).toBe('/api/rest/v2/workflow/collaboration/milestones');
  });

  it('encodes names, hints and dates without corrupting form characters', () => {
    const value = {label: 'Český & A+B = 50%', hint: 'Řádek 1\n#?=&+', dueDate: '2027-01-31'};
    api.createWorkflowMilestone(value).subscribe();
    const [url, body, options] = http.post.calls.mostRecent().args;
    const params = new URLSearchParams(body.toString());
    expect(url).toBe('/api/rest/v2/workflow/collaboration/milestones');
    expect((options.headers as HttpHeaders).get('Content-Type')).toContain('application/x-www-form-urlencoded');
    expect(params.get('label')).toBe(value.label);
    expect(params.get('hint')).toBe(value.hint);
    expect(params.get('dueDate')).toBe(value.dueDate);
    expect(params.has('id')).toBeFalse();
    expect(params.has('timestamp')).toBeFalse();
  });

  it('sends the original optimistic lock timestamp and clears optional fields', () => {
    api.updateWorkflowMilestone(label, {label: ' Nový název ', hint: '', dueDate: ''}).subscribe();
    const [url, body] = http.put.calls.mostRecent().args;
    const params = new URLSearchParams(body.toString());
    expect(url).toBe('/api/rest/v2/workflow/collaboration/milestones');
    expect(params.get('id')).toBe('7');
    expect(params.get('timestamp')).toBe('123456789');
    expect(params.get('label')).toBe('Nový název');
    expect(params.get('hint')).toBe('');
    expect(params.get('dueDate')).toBe('');
  });

  it('deletes only the requested milestone', () => {
    api.deleteWorkflowMilestone(label.id).subscribe();
    const [url, options] = http.delete.calls.mostRecent().args;
    expect(url).toBe('/api/rest/v2/workflow/collaboration/milestones');
    expect(options.params).toEqual({id: 7});
  });

  it('propagates application errors returned with HTTP 200', () => {
    http.put.and.returnValue(of({response: {status: -1, errorMessage: 'Concurrent update'}}));
    api.updateWorkflowMilestone(label, {label: 'Changed', hint: '', dueDate: ''}).subscribe({
      next: () => fail('An application failure must not be reported as a successful save'),
      error: error => expect(error.message).toBe('Concurrent update')
    });
  });

  it('rejects malformed success responses', () => {
    http.get.and.returnValue(of({response: {status: 0}}));
    api.getWorkflowMilestones().subscribe({next: () => fail('Missing data'), error: error => expect(error).toBeTruthy()});
  });
});

describe('Workflow milestone management page', () => {
  let api: jasmine.SpyObj<ApiService>;
  let dialog: jasmine.SpyObj<MatDialog>;
  let ui: jasmine.SpyObj<UIService>;
  let auth: {user: {wfCreateJobFunction: boolean}};

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['getWorkflowMilestones', 'deleteWorkflowMilestone', 'getWorkflowMilestoneJobs', 'setWorkflowJobMilestone']);
    api.getWorkflowMilestoneJobs.and.returnValue(of([]));
    api.getWorkflowMilestones.and.returnValue(of([label]));
    api.deleteWorkflowMilestone.and.returnValue(of([label]));
    dialog = jasmine.createSpyObj<MatDialog>('MatDialog', ['open']);
    dialog.open.and.returnValue({afterClosed: () => of('yes')} as any);
    ui = jasmine.createSpyObj<UIService>('UIService', ['showInfoSnackBar', 'showErrorDialogFromString']);
    auth = {user: {wfCreateJobFunction: true}};
    await TestBed.configureTestingModule({
      imports: [WorkflowMilestonesComponent, TranslateModule.forRoot()],
      providers: [provideNoopAnimations(), provideRouter([]),
        {provide: ApiService, useValue: api}, {provide: AuthService, useValue: auth},
        {provide: MatDialog, useValue: dialog}, {provide: UIService, useValue: ui},
        {provide: UserSettings, useValue: {appearance: 'fill'}}]
    }).compileComponents();
  });

  it('renders milestones and restricts all editing actions for read-only users', () => {
    auth.user.wfCreateJobFunction = false;
    const fixture = TestBed.createComponent(WorkflowMilestonesComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain(label.label);
    expect(fixture.nativeElement.querySelectorAll('.app-formbar button').length).toBe(1); // Refresh only.
    fixture.componentInstance.edit(label);
    fixture.componentInstance.remove(label);
    expect(dialog.open).not.toHaveBeenCalled();
    expect(api.deleteWorkflowMilestone).not.toHaveBeenCalled();
  });

  it('selects a row and edits it using the toolbar', () => {
    dialog.open.and.returnValue({afterClosed: () => of(null)} as any);
    const fixture = TestBed.createComponent(WorkflowMilestonesComponent);
    fixture.detectChanges();
    const buttons = fixture.nativeElement.querySelectorAll('.app-formbar button');
    expect(buttons[2].disabled).toBeTrue();
    expect(buttons[3].disabled).toBeTrue();
    const row = fixture.nativeElement.querySelector('tr.mat-mdc-row');
    expect(row.querySelector('button')).toBeNull();
    row.click();
    fixture.detectChanges();
    expect(row.classList.contains('app-selected')).toBeTrue();
    expect(buttons[2].disabled).toBeFalse();
    expect(buttons[3].disabled).toBeFalse();
    buttons[2].click();
    expect(dialog.open.calls.mostRecent().args[1].data).toEqual(label);
    api.getWorkflowMilestones.and.returnValue(of([]));
    fixture.componentInstance.load();
    fixture.detectChanges();
    expect(buttons[2].disabled).toBeTrue();
    expect(buttons[3].disabled).toBeTrue();
  });

  it('opens details in the right pane when selecting a row without leaving the list', () => {
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate');
    api.getWorkflowMilestoneJobs.and.returnValue(of([{id: 42, label: 'Book', state: 'OPEN', priority: 1, timestamp: 100, milestoneId: label.id}]));
    const fixture = TestBed.createComponent(WorkflowMilestonesComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.milestone-panel')).toBeNull();
    fixture.nativeElement.querySelector('.milestones-table tr.mat-mdc-row').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.milestones-layout').classList.contains('has-selection')).toBeTrue();
    const panel = fixture.nativeElement.querySelector('.milestone-panel');
    expect(panel.textContent).toContain(label.label);
    expect(panel.textContent).toContain('Book');
    expect(fixture.nativeElement.querySelector('.milestones-table a')).toBeNull();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('selects the milestone from a deep link while retaining the list', () => {
    spyOnProperty(TestBed.inject(ActivatedRoute), 'paramMap', 'get')
      .and.returnValue(of(convertToParamMap({id: String(label.id)})));
    const fixture = TestBed.createComponent(WorkflowMilestonesComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.selectedItem.id).toBe(label.id);
    expect(fixture.nativeElement.querySelector('.milestones-table')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.milestone-panel')).not.toBeNull();
  });

  it('selects rows with the keyboard and changes the displayed milestone', () => {
    const other = {...label, id: 8, label: 'Other'};
    api.getWorkflowMilestones.and.returnValue(of([label, other]));
    const fixture = TestBed.createComponent(WorkflowMilestonesComponent);
    fixture.detectChanges();
    const rows = fixture.nativeElement.querySelectorAll('.milestones-table tr.mat-mdc-row');
    rows[0].dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}));
    fixture.detectChanges();
    expect(fixture.componentInstance.selectedItem.id).toBe(label.id);
    rows[1].dispatchEvent(new KeyboardEvent('keydown', {key: ' ', bubbles: true}));
    fixture.detectChanges();
    expect(fixture.componentInstance.selectedItem.id).toBe(8);
    expect(fixture.nativeElement.querySelector('.milestone-panel h2').textContent).toContain('Other');
  });

  it('blocks parent actions while a job assignment is being removed', () => {
    const job = {id: 42, label: 'Book', state: 'OPEN', priority: 1, timestamp: 100, milestoneId: label.id};
    api.getWorkflowMilestoneJobs.and.returnValue(of([job]));
    const pending = new Subject<any>();
    api.setWorkflowJobMilestone.and.returnValue(pending);
    const fixture = TestBed.createComponent(WorkflowMilestonesComponent);
    fixture.detectChanges();
    fixture.componentInstance.select(label);
    fixture.detectChanges();
    fixture.debugElement.query(By.directive(WorkflowMilestoneDetailComponent)).componentInstance.removeJob(job);
    fixture.detectChanges();
    expect(fixture.componentInstance.panelSaving).toBeTrue();
    fixture.componentInstance.remove(label);
    fixture.componentInstance.edit(label);
    fixture.componentInstance.select({...label, id: 8});
    expect(dialog.open).not.toHaveBeenCalled();
    expect(fixture.componentInstance.selectedItem.id).toBe(label.id);
    pending.error(new Error('Conflict'));
    expect(fixture.componentInstance.panelSaving).toBeFalse();
  });

  it('sorts each column in both directions and restores the original order', () => {
    const first = {...label, id: 8, label: 'Alpha', hint: 'Alpha', dueDate: '2027-01-01'};
    const last = {...label, id: 9, label: 'Zulu', hint: 'Zulu', dueDate: '2027-12-31'};
    api.getWorkflowMilestones.and.returnValue(of([last, first]));
    const fixture = TestBed.createComponent(WorkflowMilestonesComponent);
    fixture.detectChanges();
    const headers = fixture.nativeElement.querySelectorAll('.mat-sort-header-container');
    const names = () => Array.from(fixture.nativeElement.querySelectorAll('tr.mat-mdc-row td:first-child') as NodeListOf<HTMLElement>)
      .map(cell => cell.textContent.trim());
    for (const header of Array.from(headers) as HTMLElement[]) {
      header.click();
      fixture.detectChanges();
      expect(names()).toEqual(['Alpha', 'Zulu']);
      header.click();
      fixture.detectChanges();
      expect(names()).toEqual(['Zulu', 'Alpha']);
      header.click();
      fixture.detectChanges();
      expect(names()).toEqual(['Zulu', 'Alpha']);
    }
  });

  it('preserves the list on a load error and allows retry', () => {
    const fixture = TestBed.createComponent(WorkflowMilestonesComponent);
    fixture.detectChanges();
    api.getWorkflowMilestones.and.returnValue(throwError(() => new Error('Offline')));
    fixture.componentInstance.load();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('Offline');
    expect(fixture.componentInstance.items).toEqual([label]);
    expect(fixture.componentInstance.loading).toBeFalse();
    api.getWorkflowMilestones.and.returnValue(of([]));
    fixture.componentInstance.load();
    expect(fixture.componentInstance.error).toBe('');
    expect(fixture.componentInstance.items).toEqual([]);
  });

  it('does not delete after canceling the confirmation', () => {
    dialog.open.and.returnValue({afterClosed: () => of('no')} as any);
    const fixture = TestBed.createComponent(WorkflowMilestonesComponent);
    fixture.detectChanges();
    fixture.componentInstance.remove(label);
    expect(api.deleteWorkflowMilestone).not.toHaveBeenCalled();
    expect(fixture.componentInstance.deleting).toBeFalse();
  });

  it('reloads after a confirmed deletion', () => {
    const fixture = TestBed.createComponent(WorkflowMilestonesComponent);
    fixture.detectChanges();
    api.getWorkflowMilestones.and.returnValue(of([]));
    fixture.componentInstance.remove(label);
    expect(api.deleteWorkflowMilestone).toHaveBeenCalledOnceWith(label.id);
    expect(fixture.componentInstance.items).toEqual([]);
    expect(fixture.componentInstance.deleting).toBeFalse();
    expect(ui.showInfoSnackBar).toHaveBeenCalled();
  });

  it('keeps the existing list when deletion fails', () => {
    api.deleteWorkflowMilestone.and.returnValue(throwError(() => new Error('Delete failed')));
    const fixture = TestBed.createComponent(WorkflowMilestonesComponent);
    fixture.detectChanges();
    fixture.componentInstance.remove(label);
    expect(fixture.componentInstance.items).toEqual([label]);
    expect(fixture.componentInstance.deleting).toBeFalse();
    expect(ui.showErrorDialogFromString).toHaveBeenCalledOnceWith('Delete failed');
    expect(ui.showInfoSnackBar).not.toHaveBeenCalled();
  });
});

describe('Workflow milestone editor', () => {
  let api: jasmine.SpyObj<ApiService>;
  let dialogRef: {close: jasmine.Spy; disableClose: boolean};
  let item: WorkflowMilestone;

  beforeEach(async () => {
    item = {...label};
    api = jasmine.createSpyObj<ApiService>('ApiService', ['createWorkflowMilestone', 'updateWorkflowMilestone', 'getWorkflowMilestones']);
    api.updateWorkflowMilestone.and.returnValue(of([label]));
    api.createWorkflowMilestone.and.returnValue(of([label]));
    dialogRef = {close: jasmine.createSpy('close'), disableClose: false};
    await TestBed.configureTestingModule({
      imports: [EditWorkflowMilestoneDialogComponent, TranslateModule.forRoot()],
      providers: [provideNoopAnimations(), {provide: MAT_DIALOG_DATA, useValue: item},
        {provide: MatDialogRef, useValue: dialogRef}, {provide: ApiService, useValue: api},
        {provide: AuthService, useValue: {user: {wfCreateJobFunction: true}}},
        {provide: UserSettings, useValue: {appearance: 'fill'}}]
    }).compileComponents();
  });

  it('validates required names and dueDate before submitting', async () => {
    const fixture = TestBed.createComponent(EditWorkflowMilestoneDialogComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const form = fixture.debugElement.query(By.directive(NgForm)).injector.get(NgForm);
    const component = fixture.componentInstance;
    component.label = '   ';
    component.save(form);
    component.label = 'Name';
    component.dueDate = 'red';
    component.save(form);
    expect(api.updateWorkflowMilestone).not.toHaveBeenCalled();
    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  it('retains the draft and allows retry after a concurrent update failure', async () => {
    api.updateWorkflowMilestone.and.returnValue(throwError(() => new Error('Concurrent update')));
    const fixture = TestBed.createComponent(EditWorkflowMilestoneDialogComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const component = fixture.componentInstance;
    const form = fixture.debugElement.query(By.directive(NgForm)).injector.get(NgForm);
    component.label = 'Changed';
    component.save(form);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('Concurrent update');
    expect(component.label).toBe('Changed');
    expect(item.label).toBe(label.label);
    expect(item.timestamp).toBe(label.timestamp);
    expect(component.saving).toBeFalse();
    expect(dialogRef.disableClose).toBeFalse();
    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  it('reloads the current server version only after an explicit request', () => {
    const fixture = TestBed.createComponent(EditWorkflowMilestoneDialogComponent);
    const component = fixture.componentInstance;
    component.label = 'Draft';
    const current = {...label, label: 'Server version', timestamp: 999, dueDate: '2027-02-28'};
    api.getWorkflowMilestones.and.returnValue(of([current]));
    component.reload();
    expect(api.getWorkflowMilestones).toHaveBeenCalledOnceWith(label.id);
    expect(component.item.timestamp).toBe(999);
    expect(component.label).toBe('Server version');
    expect(component.dueDate).toBe('2027-02-28');
    expect(item.timestamp).toBe(label.timestamp);
  });

  it('rejects invalid calendar dates, and accepts empty dates and leap days', () => {
    const component = TestBed.createComponent(EditWorkflowMilestoneDialogComponent).componentInstance;
    component.dueDate = '2027-02-30';
    expect(component.validDate).toBeFalse();
    component.dueDate = '2027-02-29';
    expect(component.validDate).toBeFalse();
    component.dueDate = '2028-02-29';
    expect(component.validDate).toBeTrue();
    component.dueDate = '';
    expect(component.validDate).toBeTrue();
  });

  it('creates a new milestone and closes only after a successful save', async () => {
    TestBed.overrideProvider(MAT_DIALOG_DATA, {useValue: null});
    const fixture = TestBed.createComponent(EditWorkflowMilestoneDialogComponent);
    const component = fixture.componentInstance;
    component.label = ' New label ';
    fixture.detectChanges();
    await fixture.whenStable();
    const form = fixture.debugElement.query(By.directive(NgForm)).injector.get(NgForm);
    component.save(form);
    expect(api.createWorkflowMilestone).toHaveBeenCalledOnceWith({label: 'New label', hint: '', dueDate: ''});
    expect(api.updateWorkflowMilestone).not.toHaveBeenCalled();
    expect(dialogRef.close).toHaveBeenCalledOnceWith(label);
  });
});
