import { HttpClient, HttpHeaders } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { NgForm } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';
import { WorkflowLabel } from '../../model/workflow-label.model';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { UIService } from '../../services/ui.service';
import { Configuration } from '../../shared/configuration';
import { UserSettings } from '../../shared/user-settings';
import { WorkflowLabelsComponent } from './workflow-labels.component';
import { EditWorkflowLabelDialogComponent } from './edit-workflow-label-dialog.component';

const label: WorkflowLabel = {id: 7, timestamp: 123456789, label: 'Skenování', hint: 'Popis', color: '#123abc'};

describe('Workflow label API', () => {
  let http: jasmine.SpyObj<HttpClient>;
  let api: ApiService;

  beforeEach(() => {
    http = jasmine.createSpyObj<HttpClient>('HttpClient', ['get', 'post', 'put', 'delete']);
    for (const method of [http.get, http.post, http.put, http.delete]) {
      method.and.returnValue(of({response: {status: 0, data: [label]}}));
    }
    api = new ApiService(http, {proarcUrl: '/api'} as Configuration);
  });

  it('reads labels from the collaboration endpoint', () => {
    api.getWorkflowLabels().subscribe(items => expect(items).toEqual([label]));
    expect(http.get.calls.mostRecent().args[0]).toBe('/api/rest/v2/workflow/collaboration/labels');
  });

  it('encodes names, hints and colors without corrupting form characters', () => {
    const value = {label: 'Český & A+B = 50%', hint: 'Řádek 1\n#?=&+', color: '#aAbBcC'};
    api.createWorkflowLabel(value).subscribe();
    const [url, body, options] = http.post.calls.mostRecent().args;
    const params = new URLSearchParams(body.toString());
    expect(url).toBe('/api/rest/v2/workflow/collaboration/labels');
    expect((options.headers as HttpHeaders).get('Content-Type')).toContain('application/x-www-form-urlencoded');
    expect(params.get('label')).toBe(value.label);
    expect(params.get('hint')).toBe(value.hint);
    expect(params.get('color')).toBe(value.color);
    expect(params.has('id')).toBeFalse();
    expect(params.has('timestamp')).toBeFalse();
  });

  it('sends the original optimistic lock timestamp and clears optional fields', () => {
    api.updateWorkflowLabel(label, {label: ' Nový název ', hint: '', color: ''}).subscribe();
    const [url, body] = http.put.calls.mostRecent().args;
    const params = new URLSearchParams(body.toString());
    expect(url).toBe('/api/rest/v2/workflow/collaboration/labels');
    expect(params.get('id')).toBe('7');
    expect(params.get('timestamp')).toBe('123456789');
    expect(params.get('label')).toBe('Nový název');
    expect(params.get('hint')).toBe('');
    expect(params.has('color')).toBeFalse();
  });

  it('deletes only the requested label', () => {
    api.deleteWorkflowLabel(label.id).subscribe();
    const [url, options] = http.delete.calls.mostRecent().args;
    expect(url).toBe('/api/rest/v2/workflow/collaboration/labels');
    expect(options.params).toEqual({id: 7});
  });

  it('propagates application errors returned with HTTP 200', () => {
    http.put.and.returnValue(of({response: {status: -1, errorMessage: 'Concurrent update'}}));
    api.updateWorkflowLabel(label, {label: 'Changed', hint: '', color: ''}).subscribe({
      next: () => fail('An application failure must not be reported as a successful save'),
      error: error => expect(error.message).toBe('Concurrent update')
    });
  });

  it('rejects malformed success responses', () => {
    http.get.and.returnValue(of({response: {status: 0}}));
    api.getWorkflowLabels().subscribe({next: () => fail('Missing data'), error: error => expect(error).toBeTruthy()});
  });
});

describe('Workflow label management page', () => {
  let api: jasmine.SpyObj<ApiService>;
  let dialog: jasmine.SpyObj<MatDialog>;
  let ui: jasmine.SpyObj<UIService>;
  let auth: {user: {wfCreateJobFunction: boolean}};

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['getWorkflowLabels', 'deleteWorkflowLabel']);
    api.getWorkflowLabels.and.returnValue(of([label]));
    api.deleteWorkflowLabel.and.returnValue(of([label]));
    dialog = jasmine.createSpyObj<MatDialog>('MatDialog', ['open']);
    dialog.open.and.returnValue({afterClosed: () => of('yes')} as any);
    ui = jasmine.createSpyObj<UIService>('UIService', ['showInfoSnackBar', 'showErrorDialogFromString']);
    auth = {user: {wfCreateJobFunction: true}};
    await TestBed.configureTestingModule({
      imports: [WorkflowLabelsComponent, TranslateModule.forRoot()],
      providers: [provideNoopAnimations(), provideRouter([]),
        {provide: ApiService, useValue: api}, {provide: AuthService, useValue: auth},
        {provide: MatDialog, useValue: dialog}, {provide: UIService, useValue: ui},
        {provide: UserSettings, useValue: {appearance: 'fill'}}]
    }).compileComponents();
  });

  it('renders labels and restricts all editing actions for read-only users', () => {
    auth.user.wfCreateJobFunction = false;
    const fixture = TestBed.createComponent(WorkflowLabelsComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain(label.label);
    expect(fixture.nativeElement.querySelectorAll('.app-formbar button').length).toBe(1); // Refresh only.
    fixture.componentInstance.edit(label);
    fixture.componentInstance.remove(label);
    expect(dialog.open).not.toHaveBeenCalled();
    expect(api.deleteWorkflowLabel).not.toHaveBeenCalled();
  });

  it('selects a row and edits it using the toolbar', () => {
    dialog.open.and.returnValue({afterClosed: () => of(null)} as any);
    const fixture = TestBed.createComponent(WorkflowLabelsComponent);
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
    api.getWorkflowLabels.and.returnValue(of([]));
    fixture.componentInstance.load();
    fixture.detectChanges();
    expect(buttons[2].disabled).toBeTrue();
    expect(buttons[3].disabled).toBeTrue();
  });

  it('sorts each column in both directions and restores the original order', () => {
    const first = {...label, id: 8, label: 'Alpha', hint: 'Alpha', color: '#000000'};
    const last = {...label, id: 9, label: 'Zulu', hint: 'Zulu', color: '#ffffff'};
    api.getWorkflowLabels.and.returnValue(of([last, first]));
    const fixture = TestBed.createComponent(WorkflowLabelsComponent);
    fixture.detectChanges();
    const headers = fixture.nativeElement.querySelectorAll('.mat-sort-header-container');
    const names = () => Array.from(fixture.nativeElement.querySelectorAll('tr.mat-mdc-row .label-preview') as NodeListOf<HTMLElement>)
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
    const fixture = TestBed.createComponent(WorkflowLabelsComponent);
    fixture.detectChanges();
    api.getWorkflowLabels.and.returnValue(throwError(() => new Error('Offline')));
    fixture.componentInstance.load();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('Offline');
    expect(fixture.componentInstance.items).toEqual([label]);
    expect(fixture.componentInstance.loading).toBeFalse();
    api.getWorkflowLabels.and.returnValue(of([]));
    fixture.componentInstance.load();
    expect(fixture.componentInstance.error).toBe('');
    expect(fixture.componentInstance.items).toEqual([]);
  });

  it('does not delete after canceling the confirmation', () => {
    dialog.open.and.returnValue({afterClosed: () => of('no')} as any);
    const fixture = TestBed.createComponent(WorkflowLabelsComponent);
    fixture.detectChanges();
    fixture.componentInstance.remove(label);
    expect(api.deleteWorkflowLabel).not.toHaveBeenCalled();
    expect(fixture.componentInstance.deleting).toBeFalse();
  });

  it('reloads after a confirmed deletion', () => {
    const fixture = TestBed.createComponent(WorkflowLabelsComponent);
    fixture.detectChanges();
    api.getWorkflowLabels.and.returnValue(of([]));
    fixture.componentInstance.remove(label);
    expect(api.deleteWorkflowLabel).toHaveBeenCalledOnceWith(label.id);
    expect(fixture.componentInstance.items).toEqual([]);
    expect(fixture.componentInstance.deleting).toBeFalse();
    expect(ui.showInfoSnackBar).toHaveBeenCalled();
  });

  it('keeps the existing list when deletion fails', () => {
    api.deleteWorkflowLabel.and.returnValue(throwError(() => new Error('Delete failed')));
    const fixture = TestBed.createComponent(WorkflowLabelsComponent);
    fixture.detectChanges();
    fixture.componentInstance.remove(label);
    expect(fixture.componentInstance.items).toEqual([label]);
    expect(fixture.componentInstance.deleting).toBeFalse();
    expect(ui.showErrorDialogFromString).toHaveBeenCalledOnceWith('Delete failed');
    expect(ui.showInfoSnackBar).not.toHaveBeenCalled();
  });
});

describe('Workflow label editor', () => {
  let api: jasmine.SpyObj<ApiService>;
  let dialogRef: {close: jasmine.Spy; disableClose: boolean};
  let item: WorkflowLabel;

  beforeEach(async () => {
    item = {...label};
    api = jasmine.createSpyObj<ApiService>('ApiService', ['createWorkflowLabel', 'updateWorkflowLabel']);
    api.updateWorkflowLabel.and.returnValue(of([label]));
    api.createWorkflowLabel.and.returnValue(of([label]));
    dialogRef = {close: jasmine.createSpy('close'), disableClose: false};
    await TestBed.configureTestingModule({
      imports: [EditWorkflowLabelDialogComponent, TranslateModule.forRoot()],
      providers: [provideNoopAnimations(), {provide: MAT_DIALOG_DATA, useValue: item},
        {provide: MatDialogRef, useValue: dialogRef}, {provide: ApiService, useValue: api},
        {provide: AuthService, useValue: {user: {wfCreateJobFunction: true}}},
        {provide: UserSettings, useValue: {appearance: 'fill'}}]
    }).compileComponents();
  });

  it('validates required names and color before submitting', async () => {
    const fixture = TestBed.createComponent(EditWorkflowLabelDialogComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const form = fixture.debugElement.query(By.directive(NgForm)).injector.get(NgForm);
    const component = fixture.componentInstance;
    component.label = '   ';
    component.save(form);
    component.label = 'Name';
    component.color = 'red';
    component.save(form);
    expect(api.updateWorkflowLabel).not.toHaveBeenCalled();
    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  it('retains the draft and allows retry after a concurrent update failure', async () => {
    api.updateWorkflowLabel.and.returnValue(throwError(() => new Error('Concurrent update')));
    const fixture = TestBed.createComponent(EditWorkflowLabelDialogComponent);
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

  it('creates a new label and closes only after a successful save', async () => {
    TestBed.overrideProvider(MAT_DIALOG_DATA, {useValue: null});
    const fixture = TestBed.createComponent(EditWorkflowLabelDialogComponent);
    const component = fixture.componentInstance;
    component.label = ' New label ';
    fixture.detectChanges();
    await fixture.whenStable();
    const form = fixture.debugElement.query(By.directive(NgForm)).injector.get(NgForm);
    component.save(form);
    expect(api.createWorkflowLabel).toHaveBeenCalledOnceWith({label: 'New label', hint: '', color: ''});
    expect(api.updateWorkflowLabel).not.toHaveBeenCalled();
    expect(dialogRef.close).toHaveBeenCalledOnceWith(label);
  });
});
