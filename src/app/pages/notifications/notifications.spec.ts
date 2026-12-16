import { MatDialog } from '@angular/material/dialog';
import { TranslateModule } from '@ngx-translate/core';
import { provideRouter } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';
import { Configuration } from '../../shared/configuration';
import { AppNotification } from '../../model/notification.model';
import { NotificationsComponent } from './notifications.component';

function notification(jobId: number | null = 42): AppNotification {
  return {id: 5, timestamp: 100, state: 'UNREAD', label: 'New comment', userId: 7, jobId};
}

describe('Notification API', () => {
  let http: jasmine.SpyObj<HttpClient>;
  let api: ApiService;
  beforeEach(() => {
    http = jasmine.createSpyObj('HttpClient', ['get', 'put']);
    api = new ApiService(http, {proarcUrl: '/api'} as Configuration);
  });
  it('loads the signed-in user notifications without accepting a recipient from the client', () => {
    http.get.and.returnValue(of({response: {status: 0, data: [notification()]}}));
    api.getNotifications().subscribe(items => expect(items.length).toBe(1));
    expect(http.get.calls.mostRecent().args[0]).toBe('/api/rest/v2/notification');
  });
  it('marks one notification read with form parameters', () => {
    http.put.and.returnValue(of({response: {status: 0, data: [true]}}));
    api.markNotificationRead(5).subscribe(read => expect(read).toBeTrue());
    const [url, body, options] = http.put.calls.mostRecent().args;
    expect(url).toBe('/api/rest/v2/notification/read');
    expect(new URLSearchParams(body.toString()).get('id')).toBe('5');
    expect((options.headers as HttpHeaders).get('Content-Type')).toContain('application/x-www-form-urlencoded');
  });
  it('rejects application errors even when HTTP succeeds', () => {
    http.put.and.returnValue(of({response: {status: -1, errorMessage: 'Denied'}}));
    api.markNotificationRead(5).subscribe({
      next: () => fail('Expected error'), error: error => expect(error.message).toBe('Denied')
    });
  });
  it('rejects invalid counts instead of showing an incorrect badge', () => {
    http.get.and.returnValue(of({response: {status: 0, data: [-1]}}));
    api.getUnreadNotificationCount().subscribe({next: () => fail('Expected error'), error: error => expect(error.message).toBe('Invalid notification count')});
  });
});

describe('Notification indicator', () => {
  let api: jasmine.SpyObj<ApiService>;
  let auth: any;
  beforeEach(() => {
    api = jasmine.createSpyObj('ApiService', ['getUnreadNotificationCount']);
    api.getUnreadNotificationCount.and.returnValue(of(2));
    auth = {user: {userId: 7}};
    TestBed.configureTestingModule({providers: [
      {provide: ApiService, useValue: api}, {provide: AuthService, useValue: auth}
    ]});
  });
  it('polls while signed in and clears the badge on logout', fakeAsync(() => {
    const service = TestBed.inject(NotificationService);
    tick(0);
    expect(service.unreadCount()).toBe(2);
    tick(30000);
    expect(api.getUnreadNotificationCount).toHaveBeenCalledTimes(2);
    auth.user = null;
    tick(1000);
    expect(service.unreadCount()).toBe(0);
    tick(30000);
    expect(api.getUnreadNotificationCount).toHaveBeenCalledTimes(2);
    TestBed.resetTestingModule();
  }));
  it('discards an old account request when the current user changes', fakeAsync(() => {
    const oldRequest = new Subject<number>();
    api.getUnreadNotificationCount.and.returnValues(oldRequest, of(1));
    const service = TestBed.inject(NotificationService);
    tick(0);
    auth.user = {userId: 8};
    tick(1000);
    oldRequest.next(9);
    expect(service.unreadCount()).toBe(1);
    TestBed.resetTestingModule();
  }));
  it('recovers after a failed poll and refreshes immediately after reading', fakeAsync(() => {
    api.getUnreadNotificationCount.and.returnValues(throwError(() => new Error('Offline')), of(3), of(0));
    const service = TestBed.inject(NotificationService);
    tick(0);
    tick(30000);
    expect(service.unreadCount()).toBe(3);
    service.refreshCount();
    expect(service.unreadCount()).toBe(0);
    TestBed.resetTestingModule();
  }));
});

describe('Notification list actions', () => {
  let api: jasmine.SpyObj<ApiService>;
  let badge: jasmine.SpyObj<NotificationService>;
  let router: jasmine.SpyObj<Router>;
  let component: NotificationsComponent;
  beforeEach(() => {
    api = jasmine.createSpyObj('ApiService', ['getNotifications', 'markNotificationRead', 'markAllNotificationsRead']);
    badge = jasmine.createSpyObj('NotificationService', ['refreshCount']);
    router = jasmine.createSpyObj('Router', ['navigate']);
    api.markNotificationRead.and.returnValue(of(true));
    component = new NotificationsComponent(api, badge, router, {queryParamMap: of(convertToParamMap({}))} as ActivatedRoute, jasmine.createSpyObj('MatDialog', ['open']));
  });
  afterEach(() => component.ngOnDestroy());
  it('waits for marking read before opening the associated job', () => {
    const result = new Subject<boolean>();
    api.markNotificationRead.and.returnValue(result);
    const item = notification();
    component.markRead(item, true);
    expect(router.navigate).not.toHaveBeenCalled();
    result.next(true);
    expect(item.state).toBe('READ');
    expect(badge.refreshCount).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledOnceWith(['/workflow2', 42], {});
  });
  it('reads a general notification without navigating to a job', () => {
    const item = notification(null);
    component.markRead(item, true);
    expect(item.state).toBe('READ');
    expect(router.navigate).not.toHaveBeenCalled();
  });
  it('keeps a failed notification unread and allows retry', () => {
    api.markNotificationRead.and.returnValue(throwError(() => new Error('Offline')));
    const item = notification();
    component.markRead(item, true);
    expect(item.state).toBe('UNREAD');
    expect(component.readFailed).toBeTrue();
    expect(component.readingId).toBeNull();
    expect(router.navigate).not.toHaveBeenCalled();
    api.markNotificationRead.and.returnValue(of(true));
    component.markRead(item, true);
    expect(router.navigate).toHaveBeenCalled();
  });
  it('opens already-read notifications without a redundant write', () => {
    const item = notification();
    item.state = 'READ';
    component.markRead(item, true);
    expect(api.markNotificationRead).not.toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledOnceWith(['/workflow2', 42], {});
  });
});

describe('Notification list rendering', () => {
  let api: jasmine.SpyObj<ApiService>;
  beforeEach(async () => {
    api = jasmine.createSpyObj('ApiService', ['getNotifications', 'markNotificationRead', 'markAllNotificationsRead']);
    api.getNotifications.and.returnValue(of([notification(), {...notification(null), id: 6, label: '<b>General message</b>'}]));
    api.markNotificationRead.and.returnValue(of(true));
    await TestBed.configureTestingModule({
      imports: [NotificationsComponent, TranslateModule.forRoot()],
      providers: [provideRouter([]), {provide: ApiService, useValue: api},
        {provide: NotificationService, useValue: {refreshCount: () => {}}}]
    }).compileComponents();
  });
  it('offers job navigation only for notifications with a job and renders generic text safely', () => {
    const fixture = TestBed.createComponent(NotificationsComponent);
    fixture.detectChanges();
    const articles = fixture.nativeElement.querySelectorAll('article');
    expect(articles[0].querySelectorAll('button').length).toBe(2);
    expect(articles[1].querySelectorAll('button').length).toBe(1);
    expect(articles[1].querySelector('.message').textContent).toBe('<b>General message</b>');
    expect(articles[1].querySelector('.message b')).toBeNull();
    articles[1].querySelector('button').click();
    fixture.detectChanges();
    expect(articles[1].classList.contains('unread')).toBeFalse();
    expect(articles[1].querySelectorAll('button').length).toBe(0);
  });
});

describe('Notification toolbar', () => {
  it('places bulk read next to refresh alongside group filters and disables it after reading all', async () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['getNotifications', 'markAllNotificationsRead', 'getNotificationPreferences']);
    api.getNotificationPreferences.and.returnValue(of({komentarWf: true, obecnyChat: true, system: true}));
    api.getNotifications.and.returnValues(of([notification()]), of([{...notification(), state: 'READ'}]));
    api.markAllNotificationsRead.and.returnValue(of(1));
    await TestBed.configureTestingModule({
      imports: [NotificationsComponent, TranslateModule.forRoot()],
      providers: [provideRouter([]), {provide: ApiService, useValue: api},
        {provide: NotificationService, useValue: {refreshCount: () => {}}}]
    }).compileComponents();
    const fixture = TestBed.createComponent(NotificationsComponent);
    fixture.detectChanges();
    const toolbar = fixture.nativeElement.querySelector('.notification-toolbar');
    expect(toolbar.querySelector('.group-filter')).not.toBeNull();
    expect(toolbar.querySelector('.refresh')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('header button')).toBeNull();
    const button: HTMLButtonElement = toolbar.querySelector('.mark-all-read');
    expect(button.nextElementSibling.classList.contains('refresh')).toBeTrue();
    const refresh: HTMLButtonElement = toolbar.querySelector('.refresh');
    const settings: HTMLButtonElement = toolbar.querySelector('.preferences-toggle');
    expect(refresh.nextElementSibling).toBe(settings);
    expect(refresh.textContent.trim()).toBe('refresh');
    expect(settings.textContent.trim()).toBe('settings');
    expect(refresh.getAttribute('aria-label')).toBeTruthy();
    expect(settings.getAttribute('aria-label')).toBeTruthy();
    expect(settings.getAttribute('aria-expanded')).toBe('false');
    expect(api.getNotificationPreferences).not.toHaveBeenCalled();
    settings.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(api.getNotificationPreferences).toHaveBeenCalledTimes(1);
    expect(settings.getAttribute('aria-expanded')).toBe('true');
    expect(fixture.nativeElement.querySelector('#notification-preferences-dialog')).toBeNull();
    expect(document.querySelector('#notification-preferences-dialog [mat-dialog-title]')).not.toBeNull();
    expect(settings.getAttribute('aria-haspopup')).toBe('dialog');
    TestBed.inject(MatDialog).closeAll();
    expect(button.disabled).toBeFalse();
    button.click();
    fixture.detectChanges();
    expect(api.markAllNotificationsRead).toHaveBeenCalledOnceWith(null);
    expect(button.disabled).toBeTrue();
  });
});

describe('Notification groups and message targets', () => {
  let api: jasmine.SpyObj<ApiService>;
  let router: jasmine.SpyObj<Router>;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let route: ActivatedRoute;
  let component: NotificationsComponent;
  beforeEach(() => {
    api = jasmine.createSpyObj('ApiService', ['getNotifications', 'markNotificationRead', 'markAllNotificationsRead']);
    api.getNotifications.and.returnValue(of([]));
    api.markNotificationRead.and.returnValue(of(true));
    router = jasmine.createSpyObj('Router', ['navigate']);
    params = new BehaviorSubject(convertToParamMap({}));
    route = {queryParamMap: params} as unknown as ActivatedRoute;
    component = new NotificationsComponent(api, {refreshCount: () => {}} as NotificationService, router, route, jasmine.createSpyObj('MatDialog', ['open']));
  });
  afterEach(() => component.ngOnDestroy());

  it('initializes the filter from the URL and discards an obsolete request', () => {
    const old = new Subject<AppNotification[]>();
    api.getNotifications.and.returnValues(old, of([{...notification(null), id: 8, group: 'system'}]));
    component.ngOnInit();
    params.next(convertToParamMap({group: 'system'}));
    old.next([notification()]);
    expect(component.group).toBe('system');
    expect(component.items.map(item => item.id)).toEqual([8]);
    expect(api.getNotifications.calls.allArgs()).toEqual([[null], ['system']]);
    component.selectGroup('obecnyChat');
    expect(router.navigate).toHaveBeenCalledWith([], {
      relativeTo: route, queryParams: {group: 'obecnyChat'}, queryParamsHandling: 'merge'
    });
  });
  it('falls back to all groups for an invalid URL and permits retry after failure', () => {
    params.next(convertToParamMap({group: 'unknown'}));
    api.getNotifications.and.returnValue(throwError(() => new Error('Offline')));
    component.ngOnInit();
    expect(component.group).toBeNull();
    expect(component.loadFailed).toBeTrue();
    api.getNotifications.and.returnValue(of([notification()]));
    component.load();
    expect(component.loadFailed).toBeFalse();
    expect(component.items.length).toBe(1);
  });
  it('opens the exact chat or workflow message and never navigates a system warning', () => {
    component.markRead({...notification(null), group: 'obecnyChat', conversationId: 123}, true);
    expect(router.navigate).toHaveBeenCalledWith(['/chat'], {queryParams: {conversationId: 123}});
    component.markRead({...notification(), group: 'komentarWf', conversationId: 321}, true);
    expect(router.navigate).toHaveBeenCalledWith(['/workflow2', 42], {queryParams: {conversationId: 321}});
    router.navigate.calls.reset();
    component.markRead({...notification(null), group: 'system'}, true);
    expect(router.navigate).not.toHaveBeenCalled();
  });
});

describe('Notification group API parameters', () => {
  it('combines group and state and omits the group parameter for all notifications', () => {
    const http = jasmine.createSpyObj<HttpClient>('HttpClient', ['get']);
    http.get.and.returnValue(of({response: {status: 0, data: []}}));
    const api = new ApiService(http, {proarcUrl: '/api'} as Configuration);
    api.getNotifications('system', 'UNREAD').subscribe();
    expect(http.get.calls.mostRecent().args[1].params).toEqual({group: 'system', state: 'UNREAD'});
    api.getNotifications(null).subscribe();
    expect(http.get.calls.mostRecent().args[1].params).toEqual({});
  });
});

describe('Bulk notification API', () => {
  it('marks all groups or only the selected group and returns the update count', () => {
    const http = jasmine.createSpyObj<HttpClient>('HttpClient', ['put']);
    http.put.and.returnValue(of({response: {status: 0, data: [2]}}));
    const api = new ApiService(http, {proarcUrl: '/api'} as Configuration);
    api.markAllNotificationsRead(null).subscribe(count => expect(count).toBe(2));
    expect(http.put.calls.mostRecent().args[0]).toBe('/api/rest/v2/notification/readAll');
    expect(http.put.calls.mostRecent().args[1]).toBeNull();
    api.markAllNotificationsRead('system').subscribe();
    expect(http.put.calls.mostRecent().args[0]).toBe('/api/rest/v2/notification/readAll?group=system');
  });
  it('rejects failed operations and invalid update counts', () => {
    const http = jasmine.createSpyObj<HttpClient>('HttpClient', ['put']);
    const api = new ApiService(http, {proarcUrl: '/api'} as Configuration);
    for (const result of [
      {response: {status: -1, errorMessage: 'Denied'}},
      {response: {status: 0, data: [-1]}},
      {response: {status: 0, data: []}}
    ]) {
      http.put.and.returnValue(of(result));
      api.markAllNotificationsRead().subscribe({
        next: () => fail('Expected error'), error: error => expect(error).toBeInstanceOf(Error)
      });
    }
  });
});

describe('Bulk notification actions', () => {
  let api: jasmine.SpyObj<ApiService>;
  let badge: jasmine.SpyObj<NotificationService>;
  let router: jasmine.SpyObj<Router>;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let component: NotificationsComponent;
  beforeEach(() => {
    api = jasmine.createSpyObj('ApiService', ['getNotifications', 'markNotificationRead', 'markAllNotificationsRead']);
    api.getNotifications.and.returnValue(of([notification()]));
    badge = jasmine.createSpyObj('NotificationService', ['refreshCount']);
    router = jasmine.createSpyObj('Router', ['navigate']);
    params = new BehaviorSubject(convertToParamMap({}));
    component = new NotificationsComponent(api, badge, router, {queryParamMap: params} as unknown as ActivatedRoute, jasmine.createSpyObj('MatDialog', ['open']));
  });
  afterEach(() => component.ngOnDestroy());

  it('marks all and reloads the list and counter only after success, preventing overlapping actions', () => {
    const result = new Subject<number>();
    api.markAllNotificationsRead.and.returnValue(result);
    component.ngOnInit();
    badge.refreshCount.calls.reset();
    component.markAllRead();
    component.markAllRead();
    component.markRead(component.items[0]);
    component.selectGroup('system');
    component.load();
    expect(component.markingAll).toBeTrue();
    expect(api.markAllNotificationsRead).toHaveBeenCalledOnceWith(null);
    expect(api.markNotificationRead).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
    expect(api.getNotifications).toHaveBeenCalledTimes(1);
    expect(badge.refreshCount).not.toHaveBeenCalled();
    api.getNotifications.and.returnValue(of([{...notification(), state: 'READ'}]));
    result.next(1);
    expect(component.markingAll).toBeFalse();
    expect(component.items[0].state).toBe('READ');
    expect(api.getNotifications).toHaveBeenCalledTimes(2);
    expect(badge.refreshCount).toHaveBeenCalled();
  });

  it('marks only the active group', () => {
    params.next(convertToParamMap({group: 'system'}));
    api.markAllNotificationsRead.and.returnValue(of(1));
    component.ngOnInit();
    component.markAllRead();
    expect(api.markAllNotificationsRead).toHaveBeenCalledOnceWith('system');
    expect(api.getNotifications.calls.allArgs()).toEqual([['system'], ['system']]);
  });

  it('keeps unread notifications on failure and permits a retry', () => {
    api.markAllNotificationsRead.and.returnValue(throwError(() => new Error('Offline')));
    component.ngOnInit();
    badge.refreshCount.calls.reset();
    component.markAllRead();
    expect(component.bulkReadFailed).toBeTrue();
    expect(component.markingAll).toBeFalse();
    expect(component.items[0].state).toBe('UNREAD');
    expect(badge.refreshCount).not.toHaveBeenCalled();
    api.markAllNotificationsRead.and.returnValue(of(1));
    component.markAllRead();
    expect(component.bulkReadFailed).toBeFalse();
    expect(badge.refreshCount).toHaveBeenCalled();
  });

  it('does nothing when there are no unread notifications', () => {
    api.getNotifications.and.returnValue(of([{...notification(), state: 'READ'}]));
    component.ngOnInit();
    component.markAllRead();
    expect(api.markAllNotificationsRead).not.toHaveBeenCalled();
  });

  it('refreshes the current filter if browser navigation changes it while a bulk operation is pending', () => {
    const result = new Subject<number>();
    params.next(convertToParamMap({group: 'obecnyChat'}));
    api.markAllNotificationsRead.and.returnValue(result);
    component.ngOnInit();
    component.markAllRead();
    const system = {...notification(null), group: 'system' as const};
    api.getNotifications.and.returnValue(of([system]));
    params.next(convertToParamMap({group: 'system'}));
    result.next(1);
    expect(api.markAllNotificationsRead).toHaveBeenCalledOnceWith('obecnyChat');
    expect(api.getNotifications.calls.mostRecent().args).toEqual(['system']);
    expect(component.items[0].state).toBe('UNREAD');
  });
});
