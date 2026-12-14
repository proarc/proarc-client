import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { WorkFlow } from '../../../model/workflow.model';
import { WorkflowGroup } from '../../../model/workflow-group.model';
import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';

@Component({
  selector: 'app-workflow-job-group',
  imports: [FormsModule, TranslateModule],
  templateUrl: './workflow-job-group.component.html',
  styles: [`
    :host { display: block; }
    select { max-width: 240px; border: 1px solid var(--pa-border); padding: 3px 6px; font-size: 12.5px; }
    .message { display: block; max-width: 240px; margin-top: 4px; font-size: 12px; font-weight: 400; }
    [role=alert] { color: var(--app-color-warn); }
  `]
})
export class WorkflowJobGroupComponent implements OnChanges, OnDestroy {
  @Input({required: true}) job!: WorkFlow;
  @Output() assigned = new EventEmitter<WorkFlow>();
  groups: WorkflowGroup[] = [];
  loading = false;
  saving = false;
  loadFailed = false;
  saveFailed = false;
  selectedGroupId: number | null = null;
  private requests = new Subscription();

  constructor(private api: ApiService, private auth: AuthService, private translator: TranslateService) {}

  get canManage(): boolean { return this.auth.user?.wfCreateJobFunction === true; }
  get groupId(): number | null { return this.job.groupId ?? null; }
  get missingGroup(): boolean { return this.groupId !== null && !this.groups.some(group => group.id === this.groupId); }

  ngOnChanges(): void {
    this.requests.unsubscribe();
    this.requests = new Subscription();
    this.saving = false;
    this.saveFailed = false;
    this.selectedGroupId = this.groupId;
    this.load();
  }

  ngOnDestroy(): void { this.requests.unsubscribe(); }

  load(): void {
    this.loading = true;
    this.loadFailed = false;
    this.groups = [];
    this.requests.add(this.api.getWorkflowGroups().subscribe({
      next: groups => {
        this.groups = [...groups].sort((a, b) => a.label.localeCompare(b.label,
          this.translator.currentLang || 'cs', {numeric: true, sensitivity: 'base'}));
        this.loading = false;
      },
      error: () => { this.loading = false; this.loadFailed = true; }
    }));
  }

  change(groupId: number | null): void {
    if (!this.canManage || this.loading || this.saving || this.loadFailed || groupId === this.groupId) return;
    if (groupId !== null && !this.groups.some(group => group.id === groupId)) return;
    this.saving = true;
    this.saveFailed = false;
    this.requests.add(this.api.setWorkflowJobGroup(this.job, groupId).subscribe({
      next: saved => {
        this.saving = false;
        this.selectedGroupId = saved.groupId ?? null;
        this.assigned.emit(saved);
      },
      error: () => {
        this.saving = false;
        this.saveFailed = true;
        this.selectedGroupId = this.groupId;
      }
    }));
  }
}
