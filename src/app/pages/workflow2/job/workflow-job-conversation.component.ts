import { Component, Input, OnChanges, OnDestroy } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { WorkflowConversation } from '../../../model/workflow-conversation.model';
import { User } from '../../../model/user.model';
import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';

@Component({
  selector: 'app-workflow-job-conversation',
  imports: [DatePipe, FormsModule, TranslateModule],
  templateUrl: './workflow-job-conversation.component.html',
  styleUrl: './workflow-job-conversation.component.scss'
})
export class WorkflowJobConversationComponent implements OnChanges, OnDestroy {
  @Input({required: true}) jobId: number;
  messages: WorkflowConversation[] = [];
  users: User[] = [];
  draft = '';
  loading = false;
  saving = false;
  loadFailed = false;
  saveFailed = false;
  private requests = new Subscription();

  constructor(private api: ApiService, public auth: AuthService) {}

  ngOnChanges(): void {
    this.requests.unsubscribe();
    this.requests = new Subscription();
    this.messages = [];
    this.users = [];
    this.draft = '';
    this.loading = this.saving = this.loadFailed = this.saveFailed = false;
    if (this.jobId == null) return;
    this.load();
    this.requests.add(this.api.getUsers().subscribe({
      next: users => this.users = users,
      error: () => {} // Messages remain available when the user directory is unavailable.
    }));
  }

  ngOnDestroy(): void { this.requests.unsubscribe(); }

  load(): void {
    if (this.loading || this.saving || this.jobId == null) return;
    this.loading = true;
    this.loadFailed = false;
    this.requests.add(this.api.getWorkflowConversation(this.jobId).subscribe({
      next: messages => { this.messages = messages; this.loading = false; },
      error: () => { this.loading = false; this.loadFailed = true; }
    }));
  }

  author(userId: number): string {
    const user = this.users.find(item => item.userId === userId)
      || (this.auth.user?.userId === userId ? this.auth.user : null);
    return user ? [user.forename, user.surname].filter(Boolean).join(' ') || user.name : '#' + userId;
  }

  send(): void {
    const comment = this.draft.trim();
    if (!comment || !this.auth.user || this.loading || this.saving || this.loadFailed || this.jobId == null) return;
    this.saving = true;
    this.saveFailed = false;
    this.requests.add(this.api.addWorkflowComment(this.jobId, comment).subscribe({
      next: message => {
        this.messages = [...this.messages, message];
        this.draft = '';
        this.saving = false;
      },
      error: () => { this.saving = false; this.saveFailed = true; }
    }));
  }
}
