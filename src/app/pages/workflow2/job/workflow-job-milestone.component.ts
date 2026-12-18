import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { WorkFlow } from '../../../model/workflow.model';
import { WorkflowMilestone } from '../../../model/workflow-milestone.model';
import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';

@Component({
  selector: 'app-workflow-job-milestone',
  imports: [FormsModule, TranslateModule],
  templateUrl: './workflow-job-milestone.component.html',
  styles: [':host { display: block; min-width: 0; } select { width: 100%; min-width: 0; box-sizing: border-box; height: 32px; padding: 3px 6px; border: 1px solid var(--pa-border); } .milestone-field { display: block; } select:disabled { pointer-events: none; } .message { display: block; max-width: 260px; margin-top: 4px; font-size: 12px; font-weight: 400; } [role=alert] { color: var(--app-color-warn); }']
})
export class WorkflowJobMilestoneComponent implements OnChanges, OnDestroy {
  @Input({required: true}) job!: WorkFlow;
  @Output() assigned = new EventEmitter<WorkFlow>();
  milestones: WorkflowMilestone[] = [];
  selectedMilestoneId: number | null = null;
  loading = false;
  saving = false;
  loadFailed = false;
  error = '';
  private requests = new Subscription();

  constructor(private api: ApiService, private auth: AuthService, private translator: TranslateService) {}
  get canManage(): boolean { return this.auth.user?.wfCreateJobFunction === true; }
  get milestoneId(): number | null { return this.job.milestoneId ?? null; }
  get milestone(): WorkflowMilestone | undefined { return this.milestones.find(item => item.id === this.milestoneId); }
  get missingMilestone(): boolean { return this.milestoneId !== null && !this.milestone; }

  get milestoneHint(): string | null {
    const item = this.milestone;
    if (!item) return null;
    const deadline = item.dueDate || this.translator.instant('workflowMilestones.noDueDate');
    const deadlineHint = this.translator.instant('workflowMilestones.dueDate') + ': ' + deadline;
    return [item.hint?.trim(), deadlineHint].filter(Boolean).join('\n');
  }

  ngOnChanges(): void {
    this.requests.unsubscribe();
    this.requests = new Subscription();
    this.saving = false;
    this.error = '';
    this.selectedMilestoneId = this.milestoneId;
    this.load();
  }

  load(): void {
    if (this.saving) return;
    this.loading = true;
    this.loadFailed = false;
    this.requests.add(this.api.getWorkflowMilestones().subscribe({
      next: items => {
        this.milestones = [...items].sort((a, b) => a.label.localeCompare(b.label,
          this.translator.currentLang || 'cs', {numeric: true, sensitivity: 'base'}));
        this.loading = false;
      },
      error: () => { this.loading = false; this.loadFailed = true; }
    }));
  }

  change(id: number | null): void {
    if (!this.canManage || this.loading || this.saving || this.loadFailed || id === this.milestoneId) return;
    if (id !== null && !this.milestones.some(item => item.id === id)) return;
    this.saving = true;
    this.error = '';
    this.requests.add(this.api.setWorkflowJobMilestone(this.job, id).subscribe({
      next: saved => {
        this.saving = false;
        this.selectedMilestoneId = saved.milestoneId ?? null;
        this.assigned.emit(saved);
      },
      error: error => {
        this.saving = false;
        this.selectedMilestoneId = this.milestoneId;
        this.error = error?.message || this.translator.instant('workflowMilestones.assignmentFailed');
      }
    }));
  }

  reloadJob(): void {
    if (this.saving || this.loading) return;
    this.saving = true;
    this.requests.add(this.api.getWorkflowJobDetail(this.job.id).subscribe({
      next: saved => {
        this.saving = false;
        this.selectedMilestoneId = saved.milestoneId ?? null;
        this.assigned.emit(saved);
        this.error = '';
        this.load();
      },
      error: error => {
        this.saving = false;
        this.error = error?.message || this.translator.instant('workflowMilestones.loadFailed');
      }
    }));
  }

  ngOnDestroy(): void { this.requests.unsubscribe(); }
}
