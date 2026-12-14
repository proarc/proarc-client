import { Component, Input, OnChanges, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatIconModule } from '@angular/material/icon';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { forkJoin, Subscription } from 'rxjs';
import { WorkflowGroup } from '../../model/workflow-group.model';
import { User } from '../../model/user.model';
import { ApiService } from '../../services/api.service';
import { UserSettings } from '../../shared/user-settings';

@Component({
  selector: 'app-workflow-group-members',
  imports: [FormsModule, MatButtonModule, MatFormFieldModule, MatSelectModule, MatProgressBarModule, MatIconModule, TranslateModule],
  templateUrl: './workflow-group-members.component.html',
  styleUrl: './workflow-group-members.component.scss'
})
export class WorkflowGroupMembersComponent implements OnChanges, OnDestroy {
  @Input({required: true}) group!: WorkflowGroup;
  @Input() canManage = false;
  @Input() blocked = false;
  users: User[] = [];
  memberIds: number[] = [];
  selectedUserId: number | null = null;
  loading = false;
  saving = false;
  loaded = false;
  error = '';
  private request?: Subscription;
  private mutation?: Subscription;

  constructor(private api: ApiService, private translator: TranslateService, public settings: UserSettings) {}

  ngOnChanges(changes: import('@angular/core').SimpleChanges): void {
    if (changes['group']) this.load();
  }

  ngOnDestroy(): void { this.request?.unsubscribe(); this.mutation?.unsubscribe(); }

  get availableUsers(): User[] { return this.users.filter(user => !this.memberIds.includes(user.userId)); }

  userLabel(id: number): string {
    const user = this.users.find(user => user.userId === id);
    if (!user) return this.translator.instant('workflowGroups.unknownUser', {id});
    const fullName = [user.forename, user.surname].filter(Boolean).join(' ');
    return fullName ? fullName + ' (' + user.name + ')' : user.name;
  }

  load(): void {
    this.request?.unsubscribe();
    this.mutation?.unsubscribe();
    this.saving = false;
    this.loading = true;
    this.loaded = false;
    this.memberIds = [];
    this.selectedUserId = null;
    this.error = '';
    this.request = forkJoin({users: this.api.getUsers(), members: this.api.getWorkflowGroupMembers(this.group.id)}).subscribe({
      next: result => {
        this.users = [...result.users].sort((a, b) => a.name.localeCompare(b.name));
        this.memberIds = result.members;
        this.loading = false;
        this.loaded = true;
      },
      error: error => { this.loading = false; this.error = error?.message || this.translator.instant('workflowGroups.membersLoadFailed'); }
    });
  }

  changeMember(userId: number | null, add: boolean): void {
    if (!this.canManage || this.blocked || this.loading || this.saving || !this.loaded || userId === null) return;
    if (add ? !this.availableUsers.some(user => user.userId === userId) : !this.memberIds.includes(userId)) return;
    this.saving = true;
    this.error = '';
    const request = add ? this.api.addWorkflowGroupMember(this.group.id, userId) : this.api.removeWorkflowGroupMember(this.group.id, userId);
    this.mutation = request.subscribe({
      next: members => { this.memberIds = members; this.selectedUserId = null; this.saving = false; },
      error: error => { this.saving = false; this.error = error?.message || this.translator.instant('workflowGroups.memberSaveFailed'); }
    });
  }
}
