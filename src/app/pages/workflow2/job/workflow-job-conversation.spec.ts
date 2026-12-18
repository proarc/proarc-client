import { TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { of, Subject, throwError } from 'rxjs';
import { WorkflowConversationStateService } from '../../../services/workflow-conversation-state.service';
import { WorkflowJobConversationComponent } from './workflow-job-conversation.component';
import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';
import { AppNotification } from '../../../model/notification.model';

describe('Workflow conversation state', () => {
  let api: jasmine.SpyObj<ApiService>;
  let notifications: any;
  let state: WorkflowConversationStateService;
  let auth: any;
  const message = {id: 11, jobId: 42, userId: 2, comment: 'Hello', created: 100};
  const notification = (id: number, jobId: number, conversationId: number, read = false): AppNotification =>
    ({id, jobId, conversationId, state: read ? 'READ' : 'UNREAD', group: 'komentarWf', userId: 1, label: '', timestamp: 100});

  beforeEach(() => {
    api = jasmine.createSpyObj('ApiService', ['getNotifications', 'markNotificationRead', 'getWorkflowConversation', 'getConversationUsers', 'addWorkflowComment']);
    api.getNotifications.and.returnValue(of([]));
    api.markNotificationRead.and.returnValue(of(true));
    api.getWorkflowConversation.and.returnValue(of([message]));
    api.getConversationUsers.and.returnValue(of([]));
    api.addWorkflowComment.and.returnValue(of({...message, id: 12, userId: 1}));
    notifications = {refreshCount: jasmine.createSpy('refreshCount')};
    state = new WorkflowConversationStateService(api, notifications);
    auth = {user: {userId: 1}};
  });

  function component(jobId = 42): WorkflowJobConversationComponent {
    const result = new WorkflowJobConversationComponent(api, auth, state);
    result.jobId = jobId;
    result.ngOnChanges();
    return result;
  }

  it('counts unique unread messages only for the current job', () => {
    api.getNotifications.and.returnValue(of([
      notification(1, 42, 11), notification(2, 42, 11), notification(3, 42, 12),
      notification(4, 43, 13), notification(5, 42, 14, true), notification(6, 42, null)
    ]));
    state.unreadCount(42).subscribe(count => expect(count).toBe(2));
    expect(api.getNotifications).toHaveBeenCalledWith('komentarWf', 'UNREAD');
  });

  it('marks only loaded messages read and refreshes the global count', () => {
    api.getNotifications.and.returnValue(of([
      notification(1, 42, 11), notification(2, 42, 12), notification(3, 43, 11)
    ]));
    state.markLoadedRead(42, [11]).subscribe();
    expect(api.markNotificationRead).toHaveBeenCalledOnceWith(1);
    expect(notifications.refreshCount).toHaveBeenCalledTimes(1);
  });

  it('keeps read failures visible to the caller for a later retry', () => {
    api.getNotifications.and.returnValue(of([notification(1, 42, 11)]));
    api.markNotificationRead.and.returnValue(throwError(() => new Error('Offline')));
    state.markLoadedRead(42, [11]).subscribe({next: () => fail('Expected error'), error: () => {}});
    expect(notifications.refreshCount).not.toHaveBeenCalled();
  });

  it('restores a closed draft and isolates other jobs and users', () => {
    const first = component();
    first.updateDraft('  Keep this text\n');
    first.ngOnDestroy();
    const reopened = component();
    expect(reopened.draft).toBe('  Keep this text\n');
    reopened.ngOnDestroy();
    const otherJob = component(43);
    expect(otherJob.draft).toBe('');
    otherJob.ngOnDestroy();
    auth.user.userId = 2;
    const otherUser = component();
    expect(otherUser.draft).toBe('');
    otherUser.ngOnDestroy();
  });

  it('keeps failed drafts and clears them only after a successful send', () => {
    const first = component();
    first.updateDraft('Retry me');
    api.addWorkflowComment.and.returnValue(throwError(() => new Error('Offline')));
    first.send();
    expect(first.saveFailed).toBeTrue();
    expect(state.getDraft(1, 42)).toBe('Retry me');
    api.addWorkflowComment.and.returnValue(of({...message, id: 12}));
    first.send();
    expect(first.draft).toBe('');
    expect(state.getDraft(1, 42)).toBe('');
    first.ngOnDestroy();
  });

  it('emits loaded message IDs only after a successful conversation load', () => {
    const pending = new Subject<any[]>();
    api.getWorkflowConversation.and.returnValue(pending);
    const first = component();
    const loaded = jasmine.createSpy('loaded');
    first.messagesLoaded.subscribe(loaded);
    expect(loaded).not.toHaveBeenCalled();
    pending.next([message]);
    expect(loaded).toHaveBeenCalledOnceWith([11]);
    first.ngOnDestroy();
  });

  it('renders the job name as plain text in the dialog heading', () => {
    TestBed.configureTestingModule({
      imports: [WorkflowJobConversationComponent, TranslateModule.forRoot()],
      providers: [
        {provide: ApiService, useValue: api}, {provide: AuthService, useValue: auth},
        {provide: WorkflowConversationStateService, useValue: state}
      ]
    });
    const fixture = TestBed.createComponent(WorkflowJobConversationComponent);
    fixture.componentRef.setInput('jobId', 42);
    fixture.componentRef.setInput('jobLabel', '<b>My job</b>');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('h2 .job-label').textContent).toBe('<b>My job</b>');
    expect(fixture.nativeElement.querySelector('h2 b')).toBeNull();
    fixture.destroy();
  });
});
