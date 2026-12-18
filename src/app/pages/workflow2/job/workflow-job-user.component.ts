import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { Task } from '../../../model/workflow.model';
import { User } from '../../../model/user.model';
import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';

@Component({
  selector: 'app-workflow-job-user',
  imports: [FormsModule, TranslateModule, MatFormFieldModule, MatSelectModule],
  templateUrl: './workflow-job-user.component.html',
  styles: [`
    :host { display: block; min-width: 0; }
    .assignment-field {
      display: block; width: 100%;
      --mat-form-field-container-height: 32px;
      --mat-form-field-container-vertical-padding: 4px;
      --mat-form-field-container-text-size: 12.5px;
      --mat-select-trigger-text-size: 12.5px;
    }
    .message { display: block; max-width: 240px; margin-top: 4px; font-size: 12px; font-weight: 400; }
    [role=alert] { color: var(--app-color-warn); }
  `]
})
export class WorkflowJobUserComponent implements OnChanges, OnDestroy {
  @Input({required: true}) task!: Task;
  @Output() assigned = new EventEmitter<Task>();
  users: User[] = [];
  loading = false;
  saving = false;
  loadFailed = false;
  saveFailed = false;
  selectedUserId: number | null = null;
  private requests = new Subscription();

  constructor(private api: ApiService, private auth: AuthService, private translator: TranslateService) {}

  get canManage(): boolean { return this.auth.user?.wfCreateJobFunction === true; }
  get assigneeUserId(): number | null { return this.task.assigneeUserId ?? null; }
  get missingUser(): boolean { return this.assigneeUserId !== null && !this.users.some(user => user.userId === this.assigneeUserId); }

  ngOnChanges(): void {
    this.requests.unsubscribe();
    this.requests = new Subscription();
    this.saving = false;
    this.saveFailed = false;
    this.selectedUserId = this.assigneeUserId;
    this.load();
  }

  ngOnDestroy(): void { this.requests.unsubscribe(); }

  load(): void {
    this.loading = true;
    this.loadFailed = false;
    this.users = [];
    this.requests.add(this.api.getUsers().subscribe({
      next: users => {
        this.users = [...users].sort((a, b) => this.userLabel(a).localeCompare(this.userLabel(b),
          this.translator.currentLang || 'cs', {numeric: true, sensitivity: 'base'}));
        this.loading = false;
      },
      error: () => { this.loading = false; this.loadFailed = true; }
    }));
  }

  userLabel(user: User): string {
    const fullName = [user.forename, user.surname].filter(Boolean).join(' ');
    return fullName ? fullName + ' (' + user.name + ')' : user.name;
  }

  change(assigneeUserId: number | null): void {
    if (!this.canManage || this.loading || this.saving || this.loadFailed || assigneeUserId === this.assigneeUserId) return;
    if (assigneeUserId !== null && !this.users.some(user => user.userId === assigneeUserId)) return;
    this.saving = true;
    this.saveFailed = false;
    this.requests.add(this.api.setWorkflowTaskUser(this.task, assigneeUserId).subscribe({
      next: saved => {
        this.saving = false;
        this.selectedUserId = saved.assigneeUserId ?? null;
        this.assigned.emit(saved);
      },
      error: () => {
        this.saving = false;
        this.saveFailed = true;
        this.selectedUserId = this.assigneeUserId;
      }
    }));
  }
}
