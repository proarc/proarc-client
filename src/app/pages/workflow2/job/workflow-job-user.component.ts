import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { WorkFlow } from '../../../model/workflow.model';
import { User } from '../../../model/user.model';
import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';

@Component({
  selector: 'app-workflow-job-user',
  imports: [FormsModule, TranslateModule],
  templateUrl: './workflow-job-user.component.html',
  styles: [`
    :host { display: block; }
    select { max-width: 240px; border: 1px solid var(--pa-border); padding: 3px 6px; font-size: 12.5px; }
    .message { display: block; max-width: 240px; margin-top: 4px; font-size: 12px; font-weight: 400; }
    [role=alert] { color: var(--app-color-warn); }
  `]
})
export class WorkflowJobUserComponent implements OnChanges, OnDestroy {
  @Input({required: true}) job!: WorkFlow;
  @Output() assigned = new EventEmitter<WorkFlow>();
  users: User[] = [];
  loading = false;
  saving = false;
  loadFailed = false;
  saveFailed = false;
  selectedUserId: number | null = null;
  private requests = new Subscription();

  constructor(private api: ApiService, private auth: AuthService, private translator: TranslateService) {}

  get canManage(): boolean { return this.auth.user?.wfCreateJobFunction === true; }
  get ownerId(): number | null { return this.job.ownerId ?? null; }
  get missingUser(): boolean { return this.ownerId !== null && !this.users.some(user => user.userId === this.ownerId); }

  ngOnChanges(): void {
    this.requests.unsubscribe();
    this.requests = new Subscription();
    this.saving = false;
    this.saveFailed = false;
    this.selectedUserId = this.ownerId;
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

  change(ownerId: number | null): void {
    if (!this.canManage || this.loading || this.saving || this.loadFailed || ownerId === this.ownerId) return;
    if (ownerId === null || !this.users.some(user => user.userId === ownerId)) return;
    this.saving = true;
    this.saveFailed = false;
    this.requests.add(this.api.setWorkflowJobUser(this.job, ownerId).subscribe({
      next: saved => {
        this.saving = false;
        this.selectedUserId = saved.ownerId ?? null;
        this.assigned.emit(saved);
      },
      error: () => {
        this.saving = false;
        this.saveFailed = true;
        this.selectedUserId = this.ownerId;
      }
    }));
  }
}
