import { AfterViewChecked, Component, ElementRef, EventEmitter, Input, Output, OnChanges, OnDestroy, SimpleChanges, ViewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { WorkflowConversation } from '../../../model/workflow-conversation.model';
import { UserDirectoryEntry } from '../../../model/user-directory-entry.model';
import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';
import { conversationAuthor } from '../../../utils/conversation';
import { WorkflowConversationStateService } from '../../../services/workflow-conversation-state.service';

@Component({
  selector: 'app-workflow-job-conversation',
  imports: [DatePipe, FormsModule, TranslateModule],
  templateUrl: './workflow-job-conversation.component.html',
  styleUrl: './workflow-job-conversation.component.scss'
})
export class WorkflowJobConversationComponent implements OnChanges, OnDestroy, AfterViewChecked {
  @Input({required: true}) jobId: number;
  @Input() jobLabel = '';
  @Output() messagesLoaded = new EventEmitter<number[]>();
  @Output() savingChange = new EventEmitter<boolean>();
  private draftUserId: number | null = null;
  private draftJobId: number | null = null;
  @Input() conversationId: number | null = null;
  targetMissing = false;
  private scrollToTarget = false;
  @ViewChild('messageList') private messageList: ElementRef<HTMLDivElement>;
  messages: WorkflowConversation[] = [];
  users: UserDirectoryEntry[] = [];
  draft = '';
  loading = false;
  saving = false;
  loadFailed = false;
  saveFailed = false;
  private requests = new Subscription();
  private scrollToEnd = false;

  constructor(private api: ApiService, public auth: AuthService, private state: WorkflowConversationStateService) {}

  ngOnChanges(changes?: SimpleChanges): void {
    if (changes && !changes['jobId']) {
      this.scrollToTarget = this.conversationId !== null;
      this.targetMissing = !this.loading && this.conversationId !== null
        && !this.messages.some(item => item.id === this.conversationId);
      return;
    }
    this.requests.unsubscribe();
    this.requests = new Subscription();
    this.messages = [];
    this.scrollToEnd = false;
    this.users = [];
    this.draftUserId = this.auth.user?.userId ?? null;
    this.draftJobId = this.jobId;
    this.draft = this.draftUserId !== null ? this.state.getDraft(this.draftUserId, this.jobId) : '';
    this.loading = this.saving = this.loadFailed = this.saveFailed = false;
    if (this.jobId == null) return;
    this.load();
    this.requests.add(this.api.getConversationUsers().subscribe({
      next: users => this.users = users,
      error: () => {} // Messages remain available when the user directory is unavailable.
    }));
  }

  ngOnDestroy(): void {
    this.updateDraft(this.draft);
    this.requests.unsubscribe();
  }

  updateDraft(text: string): void {
    this.draft = text;
    if (this.draftUserId !== null && this.draftJobId !== null) {
      this.state.setDraft(this.draftUserId, this.draftJobId, text);
    }
  }

  ngAfterViewChecked(): void {
    if (this.scrollToTarget && this.messageList) {
      const target = this.messageList.nativeElement.querySelector<HTMLElement>('[data-message-id="' + this.conversationId + '"]');
      this.scrollToTarget = false;
      if (target) {
        target.scrollIntoView({block: 'center'});
        this.scrollToEnd = false;
      }
    }
    if (!this.scrollToEnd || !this.messageList) return;
    const element = this.messageList.nativeElement;
    element.scrollTop = element.scrollHeight;
    this.scrollToEnd = false;
  }

  load(): void {
    if (this.loading || this.saving || this.jobId == null) return;
    this.loading = true;
    this.loadFailed = false;
    this.requests.add(this.api.getWorkflowConversation(this.jobId).subscribe({
      next: messages => {
        this.messages = messages;
        this.messagesLoaded.emit(messages.map(message => message.id));
        this.loading = false;
        this.scrollToEnd = this.conversationId === null;
        this.scrollToTarget = this.conversationId !== null;
        this.targetMissing = this.conversationId !== null && !messages.some(item => item.id === this.conversationId);
      },
      error: () => { this.loading = false; this.loadFailed = true; }
    }));
  }

  author(userId: number): string {
    const user = this.users.find(item => item.userId === userId)
      || (this.auth.user?.userId === userId ? this.auth.user : null);
    return conversationAuthor(user, userId);
  }

  send(): void {
    const comment = this.draft.trim();
    if (!comment || !this.auth.user || this.loading || this.saving || this.loadFailed || this.jobId == null) return;
    this.saving = true;
    this.savingChange.emit(true);
    this.saveFailed = false;
    this.requests.add(this.api.addWorkflowComment(this.jobId, comment).subscribe({
      next: message => {
        this.messages = [...this.messages, message];
        this.scrollToEnd = true;
        this.updateDraft('');
        this.saving = false;
        this.savingChange.emit(false);
      },
      error: () => { this.saving = false; this.savingChange.emit(false); this.saveFailed = true; }
    }));
  }
}
