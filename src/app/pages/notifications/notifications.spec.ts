import { TranslateModule } from '@ngx-translate/core';
import { provideRouter } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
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
    api = jasmine.createSpyObj('ApiService', ['getNotifications', 'markNotificationRead']);
    badge = jasmine.createSpyObj('NotificationService', ['refreshCount']);
    router = jasmine.createSpyObj('Router', ['navigate']);
    api.markNotificationRead.and.returnValue(of(true));
    component = new NotificationsComponent(api, badge, router);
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
    expect(router.navigate).toHaveBeenCalledOnceWith(['/workflow2', 42]);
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
    expect(router.navigate).toHaveBeenCalledOnceWith(['/workflow2', 42]);
  });
});

describe('Notification list rendering', () => {
  let api: jasmine.SpyObj<ApiService>;
  beforeEach(async () => {
    api = jasmine.createSpyObj('ApiService', ['getNotifications', 'markNotificationRead']);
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
