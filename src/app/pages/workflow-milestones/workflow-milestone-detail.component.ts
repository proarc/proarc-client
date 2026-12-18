import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core';
import { RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { WorkflowMilestone, WorkflowMilestoneJob } from '../../model/workflow-milestone.model';
import { ApiService } from '../../services/api.service';
import { UIService } from '../../services/ui.service';

@Component({
  selector: 'app-workflow-milestone-detail',
  imports: [RouterModule, TranslateModule, MatButtonModule, MatIconModule, MatProgressBarModule, MatTableModule, MatTooltipModule],
  templateUrl: './workflow-milestone-detail.component.html',
  styleUrl: './workflow-milestone-detail.component.scss'
})
export class WorkflowMilestoneDetailComponent implements OnChanges, OnDestroy {
  @Input({required: true}) milestone!: WorkflowMilestone;
  @Input() canManage = false;
  @Input() blocked = false;
  @Output() busyChange = new EventEmitter<boolean>();
  jobs: WorkflowMilestoneJob[] = [];
  columns = ['label', 'state', 'priority', 'actions'];
  loading = false;
  saving = false;
  loaded = false;
  error = '';
  private request?: Subscription;
  private mutation?: Subscription;

  constructor(private api: ApiService, private translator: TranslateService, private ui: UIService) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['milestone']) {
      this.request?.unsubscribe();
      this.mutation?.unsubscribe();
      if (this.saving) this.busyChange.emit(false);
      this.saving = false;
      this.loaded = false;
      this.jobs = [];
      this.load();
    } else if (changes['blocked'] && !this.blocked && !this.loaded && !this.loading) {
      this.load();
    }
  }

  load(): void {
    if (this.blocked || this.saving) return;
    this.request?.unsubscribe();
    this.jobs = [];
    this.loaded = false;
    this.loading = true;
    this.error = '';
    this.request = this.api.getWorkflowMilestoneJobs(this.milestone.id).subscribe({
      next: jobs => { this.jobs = jobs; this.loaded = true; this.loading = false; },
      error: error => {
        this.loading = false;
        this.error = error?.message || this.translator.instant('workflowMilestones.loadFailed');
      }
    });
  }

  removeJob(job: WorkflowMilestoneJob): void {
    if (!this.canManage || this.blocked || this.loading || this.saving || !this.loaded
        || !this.jobs.some(item => item.id === job.id)) return;
    this.saving = true;
    this.busyChange.emit(true);
    this.error = '';
    this.mutation = this.api.setWorkflowJobMilestone(job, null).subscribe({
      next: () => {
        this.jobs = this.jobs.filter(item => item.id !== job.id);
        this.saving = false;
        this.busyChange.emit(false);
        this.ui.showInfoSnackBar(this.translator.instant('workflowMilestones.jobRemoved'));
      },
      error: error => {
        this.saving = false;
        this.busyChange.emit(false);
        this.error = error?.message || this.translator.instant('workflowMilestones.assignmentFailed');
      }
    });
  }

  ngOnDestroy(): void { this.request?.unsubscribe(); this.mutation?.unsubscribe(); }
}
