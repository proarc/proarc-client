import { ElementRef, SimpleChange } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { ChatComponent } from './chat.component';
import { WorkflowJobConversationComponent } from '../workflow2/job/workflow-job-conversation.component';
import { WorkflowConversation } from '../../model/workflow-conversation.model';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { Configuration } from '../../shared/configuration';
import { conversationId } from '../../utils/conversation';
import { WorkflowConversationStateService } from '../../services/workflow-conversation-state.service';

function page(first: number, count = 10): WorkflowConversation[] {
  return Array.from({length: count}, (_, index): WorkflowConversation => ({
    id: first + index, jobId: null, userId: 2, comment: 'Message ' + (first + index), created: 100
  }));
}

describe('General chat API', () => {
  let http: jasmine.SpyObj<HttpClient>;
  let api: ApiService;
  beforeEach(() => {
    http = jasmine.createSpyObj('HttpClient', ['get', 'post']);
    api = new ApiService(http, {proarcUrl: '/api'} as Configuration);
  });
  it('uses the latest ten by default and sends exclusive history cursors', () => {
    http.get.and.returnValue(of({response: {status: 0, data: page(11)}}));
    api.getChatMessages().subscribe(messages => expect(messages.length).toBe(10));
    expect(http.get.calls.mostRecent().args[0]).toBe('/api/rest/v2/chat');
    expect(http.get.calls.mostRecent().args[1].params).toEqual({limit: 10});
    api.getChatMessages({beforeId: 11}).subscribe();
    expect(http.get.calls.mostRecent().args[1].params).toEqual({limit: 10, beforeId: 11});
    api.getChatMessages({afterId: 20, limit: 5}).subscribe();
    expect(http.get.calls.mostRecent().args[1].params).toEqual({limit: 5, afterId: 20});
  });
  it('posts only trimmed text using form encoding', () => {
    http.post.and.returnValue(of({response: {status: 0, data: page(1, 1)}}));
    api.sendChatMessage(' Hello ').subscribe(message => expect(message.id).toBe(1));
    const [url, body, options] = http.post.calls.mostRecent().args;
    expect(url).toBe('/api/rest/v2/chat');
    expect(new URLSearchParams(body.toString()).get('comment')).toBe('Hello');
    expect(new URLSearchParams(body.toString()).has('userId')).toBeFalse();
    expect((options.headers as HttpHeaders).get('Content-Type')).toContain('application/x-www-form-urlencoded');
  });
  it('rejects application failures, workflow messages and unsafe IDs', () => {
    for (const result of [
      {response: {status: -1, errorMessage: 'Denied'}},
      {response: {status: 0, data: [{...page(1, 1)[0], jobId: 42}]}},
      {response: {status: 0, data: [{...page(1, 1)[0], id: Number.MAX_SAFE_INTEGER + 1}]}}
    ]) {
      http.get.and.returnValue(of(result));
      api.getChatMessages().subscribe({next: () => fail('Expected error'), error: error => expect(error).toBeInstanceOf(Error)});
    }
  });
  it('accepts only exact positive target IDs with room for an exclusive cursor', () => {
    expect(conversationId('123')).toBe(123);
    for (const value of [null, '', '0', '-1', '1.5', '12x', '1e3', String(Number.MAX_SAFE_INTEGER)]) {
      expect(conversationId(value)).toBeNull();
    }
  });
});

describe('General chat history and lifecycle', () => {
  let api: jasmine.SpyObj<ApiService>;
  let auth: any;
  let router: jasmine.SpyObj<Router>;
  let route: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let chat: ChatComponent;
  beforeEach(() => {
    api = jasmine.createSpyObj('ApiService', ['getChatMessages', 'sendChatMessage', 'getConversationUsers']);
    api.getChatMessages.and.returnValue(of(page(11)));
    api.getConversationUsers.and.returnValue(of([{userId: 2, name: 'remote', forename: 'Jana', surname: 'Nováková', organization: 'Knihovna B'}]));
    api.sendChatMessage.and.returnValue(of(page(21, 1)[0]));
    auth = {user: {userId: 1, name: 'Author'}};
    router = jasmine.createSpyObj('Router', ['navigate']);
    route = new BehaviorSubject(convertToParamMap({}));
    chat = new ChatComponent(api, auth, {queryParamMap: route} as unknown as ActivatedRoute, router);
  });
  afterEach(() => chat.ngOnDestroy());

  it('loads the latest ten then exclusive older pages and preserves the visible position', fakeAsync(() => {
    chat.ngOnInit();
    tick(0);
    expect(api.getChatMessages).toHaveBeenCalledOnceWith({limit: 10});
    expect(api.getConversationUsers).toHaveBeenCalledTimes(1);
    expect(chat.author(2)).toBe('Jana Nováková (Knihovna B)');
    const element = document.createElement('div');
    Object.defineProperty(element, 'scrollTop', {value: 0, writable: true});
    let height = 400;
    Object.defineProperty(element, 'scrollHeight', {get: () => height});
    Object.defineProperty(element, 'clientHeight', {get: () => 100});
    chat.messageList = new ElementRef(element);
    chat.ngAfterViewChecked();
    element.scrollTop = 100;
    const older = new Subject<WorkflowConversation[]>();
    api.getChatMessages.and.returnValue(older);
    chat.loadOlder();
    chat.loadOlder();
    expect(api.getChatMessages).toHaveBeenCalledTimes(2);
    expect(api.getChatMessages.calls.mostRecent().args[0]).toEqual({beforeId: 11, limit: 10});
    element.scrollTop = 160; // The reader can keep scrolling while HTTP is pending.
    older.next(page(1));
    older.complete();
    height = 700;
    chat.ngAfterViewChecked();
    expect(element.scrollTop).toBe(460);
    expect(chat.messages.map(message => message.id)).toEqual(page(1, 20).map(message => message.id));
    api.getChatMessages.and.returnValue(of([]));
    chat.loadOlder();
    expect(chat.hasOlder).toBeFalse();
    chat.loadOlder();
    expect(api.getChatMessages).toHaveBeenCalledTimes(3);
    chat.ngOnDestroy();
  }));

  it('keeps history on failure and permits a retry', fakeAsync(() => {
    chat.ngOnInit();
    tick(0);
    api.getChatMessages.and.returnValue(throwError(() => new Error('Offline')));
    chat.loadOlder();
    expect(chat.olderFailed).toBeTrue();
    expect(chat.hasOlder).toBeTrue();
    expect(chat.messages.length).toBe(10);
    expect(chat.loadingOlder).toBeFalse();
    api.getChatMessages.and.returnValue(of(page(6, 5)));
    chat.loadOlder();
    expect(chat.olderFailed).toBeFalse();
    expect(chat.hasOlder).toBeFalse();
    expect(chat.messages.length).toBe(15);
    chat.ngOnDestroy();
  }));

  it('opens a distant notification directly and pages forward without fetching the whole history', fakeAsync(() => {
    route.next(convertToParamMap({conversationId: '123'}));
    api.getChatMessages.and.returnValues(of(page(114)), of(page(124)), of(page(134, 2)));
    chat.ngOnInit();
    tick(0);
    expect(api.getChatMessages).toHaveBeenCalledOnceWith({beforeId: 124, limit: 10});
    expect(chat.targetId).toBe(123);
    expect(chat.targetMissing).toBeFalse();
    tick(10000);
    expect(api.getChatMessages).toHaveBeenCalledTimes(1);
    chat.loadNewer();
    expect(api.getChatMessages.calls.mostRecent().args[0]).toEqual({afterId: 123, limit: 10});
    expect(chat.hasNewer).toBeTrue();
    chat.loadNewer();
    expect(chat.hasNewer).toBeFalse();
    expect(chat.messages.length).toBe(22);
    chat.ngOnDestroy();
  }));

  it('drains full new-message pages and deduplicates its own concurrently sent message', fakeAsync(() => {
    api.getChatMessages.and.returnValues(of(page(1)), of(page(11)), of(page(21, 2)));
    api.sendChatMessage.and.returnValue(of(page(22, 1)[0]));
    chat.ngOnInit();
    tick(0);
    chat.draft = ' Hello ';
    chat.send();
    expect(chat.messages.at(-1).id).toBe(22);
    tick(10000);
    expect(api.getChatMessages.calls.allArgs()).toEqual([
      [{limit: 10}], [{afterId: 10, limit: 10}], [{afterId: 20, limit: 10}]
    ]);
    expect(chat.messages.length).toBe(22);
    expect(chat.messages.map(message => message.id)).toEqual(page(1, 22).map(message => message.id));
    expect(chat.draft).toBe('');
    chat.ngOnDestroy();
  }));

  it('does not pull a reader away from older messages when polling', fakeAsync(() => {
    chat.ngOnInit();
    tick(0);
    const element = document.createElement('div');
    Object.defineProperty(element, 'scrollTop', {value: 0, writable: true});
    Object.defineProperty(element, 'scrollHeight', {value: 1000});
    Object.defineProperty(element, 'clientHeight', {value: 100});
    chat.messageList = new ElementRef(element);
    chat.ngAfterViewChecked();
    element.scrollTop = 100;
    api.getChatMessages.and.returnValue(of(page(21, 1)));
    tick(10000);
    chat.ngAfterViewChecked();
    expect(element.scrollTop).toBe(100);
    expect(chat.newMessages).toBeTrue();
    chat.latest();
    chat.ngAfterViewChecked();
    expect(element.scrollTop).toBe(1000);
    expect(chat.newMessages).toBeFalse();
    chat.ngOnDestroy();
  }));

  it('keeps the draft after failed sending and never repeats a pending post', fakeAsync(() => {
    chat.ngOnInit();
    tick(0);
    const post = new Subject<WorkflowConversation>();
    api.sendChatMessage.and.returnValue(post);
    chat.draft = 'My draft';
    chat.send();
    chat.send();
    expect(api.sendChatMessage).toHaveBeenCalledOnceWith('My draft');
    post.error(new Error('Offline'));
    expect(chat.draft).toBe('My draft');
    expect(chat.saveFailed).toBeTrue();
    expect(chat.saving).toBeFalse();
    chat.ngOnDestroy();
  }));

  it('cancels old target requests and clears account data and polling on logout', fakeAsync(() => {
    const old = new Subject<WorkflowConversation[]>();
    api.getChatMessages.and.returnValues(old, of(page(114)));
    chat.ngOnInit();
    tick(0);
    route.next(convertToParamMap({conversationId: '123'}));
    old.next(page(1));
    expect(chat.messages[0].id).toBe(114);
    chat.draft = 'Private draft';
    auth.user = null;
    tick(1000);
    expect(chat.messages).toEqual([]);
    expect(chat.users).toEqual([]);
    expect(chat.draft).toBe('');
    tick(30000);
    expect(api.getChatMessages).toHaveBeenCalledTimes(2);
    chat.ngOnDestroy();
  }));
});

describe('Chat rendering and workflow message navigation', () => {
  it('renders chat text safely and provides access to history', fakeAsync(() => {
    const api = jasmine.createSpyObj('ApiService', ['getChatMessages', 'sendChatMessage', 'getConversationUsers']);
    api.getChatMessages.and.returnValue(of([{...page(1, 1)[0], comment: '<img src=x onerror=alert(1)>'}]));
    api.getConversationUsers.and.returnValue(of([{userId: 2, name: 'remote', forename: 'Jana', surname: 'Nováková', organization: '<b>Knihovna B</b>'}]));
    TestBed.configureTestingModule({
      imports: [ChatComponent, TranslateModule.forRoot()],
      providers: [provideRouter([]), {provide: ApiService, useValue: api}, {provide: AuthService, useValue: {user: {userId: 1}}}]
    });
    const fixture = TestBed.createComponent(ChatComponent);
    fixture.detectChanges();
    tick(0);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('article p').textContent).toBe('<img src=x onerror=alert(1)>');
    expect(fixture.nativeElement.querySelector('article img')).toBeNull();
    expect(fixture.nativeElement.querySelector('article strong').textContent).toBe('Jana Nováková (<b>Knihovna B</b>)');
    expect(fixture.nativeElement.querySelector('article strong b')).toBeNull();
    fixture.destroy();
  }));

  it('highlights a workflow target without discarding the draft when the query parameter changes', () => {
    const api = jasmine.createSpyObj('ApiService', ['getWorkflowConversation', 'getConversationUsers']);
    api.getWorkflowConversation.and.returnValue(of(page(1, 2)));
    api.getConversationUsers.and.returnValue(of([]));
    const component = new WorkflowJobConversationComponent(api, {user: {userId: 1}} as AuthService, new WorkflowConversationStateService(api, null));
    component.jobId = 42;
    component.conversationId = 1;
    component.ngOnChanges();
    const element = document.createElement('div');
    const target = document.createElement('article');
    target.dataset['messageId'] = '1';
    target.scrollIntoView = jasmine.createSpy('scrollIntoView');
    element.appendChild(target);
    component['messageList'] = new ElementRef(element);
    component.ngAfterViewChecked();
    expect(target.scrollIntoView).toHaveBeenCalledWith({block: 'center'});
    component.draft = 'Keep me';
    component.conversationId = 2;
    component.ngOnChanges({conversationId: new SimpleChange(1, 2, false)});
    expect(component.draft).toBe('Keep me');
    expect(api.getWorkflowConversation).toHaveBeenCalledTimes(1);
    expect(api.getConversationUsers).toHaveBeenCalledTimes(1);
    component.users = [{userId: 9, name: 'other-organization', forename: 'Jana', surname: 'Nováková', organization: 'Knihovna B'}];
    expect(component.author(9)).toBe('Jana Nováková (Knihovna B)');
    expect(component.author(999)).toBe('#999');
    component.users[0].organization = '   ';
    expect(component.author(9)).toBe('Jana Nováková');
    component.users[0].organization = null;
    expect(component.author(9)).toBe('Jana Nováková');
    component.ngOnDestroy();
  });
});

describe('Conversation user directory', () => {
  it('uses the unrestricted display directory while keeping the ordinary user endpoint', () => {
    const http = jasmine.createSpyObj<HttpClient>('HttpClient', ['get']);
    const authors = [
      {userId: 1, name: 'local', forename: 'Petr', surname: 'Novák', organization: 'Knihovna A'},
      {userId: 2, name: 'remote', forename: 'Jana', surname: 'Nováková', organization: 'Knihovna B'}
    ];
    http.get.and.returnValue(of({response: {status: 0, data: authors}}));
    const api = new ApiService(http, {proarcUrl: '/api'} as Configuration);
    api.getConversationUsers().subscribe(users => expect(users).toEqual(authors));
    expect(http.get.calls.mostRecent().args[0]).toBe('/api/rest/v2/user/directory');
    api.getUsers().subscribe();
    expect(http.get.calls.mostRecent().args[0]).toBe('/api/rest/v2/user');
  });

  it('rejects a failed directory response instead of using an incomplete author list', () => {
    const http = jasmine.createSpyObj<HttpClient>('HttpClient', ['get']);
    http.get.and.returnValue(of({response: {status: -1, errorMessage: 'Directory unavailable'}}));
    const api = new ApiService(http, {proarcUrl: '/api'} as Configuration);
    api.getConversationUsers().subscribe({
      next: () => fail('Expected error'),
      error: error => expect(error.message).toBe('Directory unavailable')
    });
  });
});
