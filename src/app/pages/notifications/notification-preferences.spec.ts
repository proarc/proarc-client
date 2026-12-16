import { HttpClient, HttpParams } from '@angular/common/http';
import { MatDialogRef } from '@angular/material/dialog';
import { TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { of, Subject, throwError } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { Configuration } from '../../shared/configuration';
import { NotificationPreferences } from '../../model/notification-preferences.model';
import { NotificationPreferencesComponent } from './notification-preferences.component';

const defaults: NotificationPreferences = {komentarWf: true, obecnyChat: true, system: true};

describe('Notification preference API', () => {
  it('uses the authenticated user and sends only the two editable groups', () => {
    const http = jasmine.createSpyObj<HttpClient>('HttpClient', ['get', 'put']);
    http.get.and.returnValue(of({response: {status: 0, data: [defaults]}}));
    const saved: NotificationPreferences = {komentarWf: false, obecnyChat: false, system: true};
    http.put.and.returnValue(of({response: {status: 0, data: [saved]}}));
    const api = new ApiService(http, {proarcUrl: '/api'} as Configuration);
    api.getNotificationPreferences().subscribe(value => expect(value).toEqual(defaults));
    expect(http.get.calls.mostRecent().args[0]).toBe('/api/rest/v2/notification/preferences');
    api.saveNotificationPreferences({...saved, system: false} as any).subscribe(value => expect(value.system).toBeTrue());
    const [url, body] = http.put.calls.mostRecent().args;
    expect(url).toBe('/api/rest/v2/notification/preferences');
    expect((body as HttpParams).get('komentarWf')).toBe('false');
    expect((body as HttpParams).get('obecnyChat')).toBe('false');
    expect((body as HttpParams).has('system')).toBeFalse();
    expect((body as HttpParams).has('userId')).toBeFalse();
  });

  it('rejects invalid preferences and a disabled system group', () => {
    const http = jasmine.createSpyObj<HttpClient>('HttpClient', ['get']);
    const api = new ApiService(http, {proarcUrl: '/api'} as Configuration);
    for (const result of [
      {response: {status: -1, errorMessage: 'Denied'}},
      {response: {status: 0, data: [{komentarWf: false, obecnyChat: false, system: false}]}},
      {response: {status: 0, data: [{}]}}
    ]) {
      http.get.and.returnValue(of(result));
      api.getNotificationPreferences().subscribe({next: () => fail('Expected error'), error: error => expect(error).toBeInstanceOf(Error)});
    }
  });
});

describe('Notification preference controls', () => {
  let api: jasmine.SpyObj<ApiService>;
  let component: NotificationPreferencesComponent;
  let dialogRef: MatDialogRef<NotificationPreferencesComponent>;
  beforeEach(() => {
    api = jasmine.createSpyObj('ApiService', ['getNotificationPreferences', 'saveNotificationPreferences']);
    api.getNotificationPreferences.and.returnValue(of(defaults));
    dialogRef = {close: jasmine.createSpy('close'), disableClose: false} as unknown as MatDialogRef<NotificationPreferencesComponent>;
    component = new NotificationPreferencesComponent(api, dialogRef);
  });
  afterEach(() => component.ngOnDestroy());

  it('loads settings only when opened and keeps an unchanged form unsavable', () => {
    expect(api.getNotificationPreferences).not.toHaveBeenCalled();
    component.ngOnInit();
    expect(api.getNotificationPreferences).toHaveBeenCalledTimes(1);
    expect(component.loaded).toBeTrue();
    expect(component.dirty).toBeFalse();
    component.save();
    expect(api.saveNotificationPreferences).not.toHaveBeenCalled();
  });

  it('persists selections and prevents a duplicate save', () => {
    const result = new Subject<NotificationPreferences>();
    api.saveNotificationPreferences.and.returnValue(result);
    component.ngOnInit();
    component.preferences.komentarWf = false;
    component.changed();
    component.save();
    component.save();
    component.close();
    expect(dialogRef.close).not.toHaveBeenCalled();
    expect(dialogRef.disableClose).toBeTrue();
    expect(api.saveNotificationPreferences).toHaveBeenCalledOnceWith({komentarWf: false, obecnyChat: true});
    result.next({komentarWf: false, obecnyChat: true, system: true});
    expect(component.saved).toBeTrue();
    expect(component.dirty).toBeFalse();
    expect(component.saving).toBeFalse();
    expect(dialogRef.disableClose).toBeFalse();
    component.close();
    expect(dialogRef.close).toHaveBeenCalledTimes(1);
  });

  it('retains the selection after a failed save and permits retry', () => {
    component.ngOnInit();
    component.preferences.obecnyChat = false;
    api.saveNotificationPreferences.and.returnValue(throwError(() => new Error('Offline')));
    component.save();
    expect(component.preferences.obecnyChat).toBeFalse();
    expect(component.saveFailed).toBeTrue();
    expect(component.dirty).toBeTrue();
    api.saveNotificationPreferences.and.returnValue(of({komentarWf: true, obecnyChat: false, system: true}));
    component.save();
    expect(component.saved).toBeTrue();
    expect(component.saveFailed).toBeFalse();
  });

  it('cannot overwrite settings after a failed initial load', () => {
    api.getNotificationPreferences.and.returnValue(throwError(() => new Error('Offline')));
    component.ngOnInit();
    component.preferences.obecnyChat = false;
    component.save();
    expect(api.saveNotificationPreferences).not.toHaveBeenCalled();
    expect(component.loadFailed).toBeTrue();
    api.getNotificationPreferences.and.returnValue(of(defaults));
    component.load();
    expect(component.loaded).toBeTrue();
    expect(component.loadFailed).toBeFalse();
  });

  it('renders system notifications permanently enabled and loads saved settings', async () => {
    api.getNotificationPreferences.and.returnValue(of({komentarWf: false, obecnyChat: true, system: true}));
    await TestBed.configureTestingModule({
      imports: [NotificationPreferencesComponent, TranslateModule.forRoot()],
      providers: [{provide: ApiService, useValue: api}, {provide: MatDialogRef, useValue: dialogRef}]
    }).compileComponents();
    const fixture = TestBed.createComponent(NotificationPreferencesComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const inputs: NodeListOf<HTMLInputElement> = fixture.nativeElement.querySelectorAll('input');
    expect(inputs.length).toBe(3);
    expect(inputs[0].checked).toBeFalse();
    expect(inputs[1].checked).toBeTrue();
    expect(inputs[2].checked).toBeTrue();
    expect(inputs[2].disabled).toBeTrue();
    fixture.destroy();
  });
});
