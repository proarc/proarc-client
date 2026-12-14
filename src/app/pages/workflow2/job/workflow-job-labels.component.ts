import { Component, Input, OnChanges, OnDestroy } from '@angular/core';
import { MatMenuModule } from '@angular/material/menu';
import { MatDialog } from '@angular/material/dialog';
import { UserSettings } from '../../../shared/user-settings';
import { EditWorkflowLabelDialogComponent } from '../../workflow-labels/edit-workflow-label-dialog.component';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { WorkflowLabel } from '../../../model/workflow-label.model';
import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';

@Component({
  selector: 'app-workflow-job-labels',
  imports: [MatMenuModule, TranslateModule],
  templateUrl: './workflow-job-labels.component.html',
  styleUrl: './workflow-job-labels.component.scss'
})
export class WorkflowJobLabelsComponent implements OnChanges, OnDestroy {
  @Input({required: true}) jobId: number;
  labels: WorkflowLabel[] = [];
  catalog: WorkflowLabel[] = [];
  loading = false;
  saving = false;
  catalogLoading = false;
  creating = false;
  loadError = '';
  saveError = '';
  catalogError = '';
  private requests = new Subscription();

  constructor(private api: ApiService, private auth: AuthService,
    private translator: TranslateService, private dialog: MatDialog, private settings: UserSettings) {}

  get canManage(): boolean { return this.auth.user?.wfCreateJobFunction === true; }

  get availableLabels(): WorkflowLabel[] {
    const assigned = new Set(this.labels.map(label => label.id));
    return this.catalog.filter(label => !assigned.has(label.id));
  }

  ngOnChanges(): void {
    this.requests.unsubscribe();
    this.requests = new Subscription();
    this.labels = [];
    this.catalog = [];
    this.loading = this.saving = this.catalogLoading = this.creating = false;
    this.loadError = this.saveError = this.catalogError = '';
    if (this.jobId != null) this.load();
  }

  ngOnDestroy(): void { this.requests.unsubscribe(); }

  load(): void {
    if (this.loading || this.saving || this.jobId == null) return;
    this.loading = true;
    this.loadError = '';
    this.requests.add(this.api.getWorkflowJobLabels(this.jobId).subscribe({
      next: labels => { this.labels = labels; this.loading = false; },
      error: error => {
        this.loading = false;
        this.loadError = error?.message || this.translator.instant('workflowLabels.loadFailed');
      }
    }));
  }

  loadCatalog(): void {
    if (!this.canManage || this.catalogLoading) return;
    this.catalogLoading = true;
    this.catalogError = '';
    this.requests.add(this.api.getWorkflowLabels().subscribe({
      next: labels => { this.catalog = labels; this.catalogLoading = false; },
      error: error => {
        this.catalogLoading = false;
        this.catalogError = error?.message || this.translator.instant('workflowLabels.loadFailed');
      }
    }));
  }

  createLabel(): void {
    if (!this.canManage || this.loading || this.saving || this.creating || this.loadError || this.jobId == null) return;
    this.creating = true;
    const ref = this.dialog.open<EditWorkflowLabelDialogComponent, null, WorkflowLabel>(EditWorkflowLabelDialogComponent, {
      data: null, width: '560px', maxWidth: '95vw',
      panelClass: ['app-form-view-' + this.settings.appearance]
    });
    this.requests.add(ref.afterClosed().subscribe(label => {
      this.creating = false;
      if (label) {
        this.catalog = [...this.catalog.filter(item => item.id !== label.id), label];
        this.change(label, true);
      }
    }));
  }

  change(label: WorkflowLabel, add: boolean): void {
    if (!this.canManage || this.loading || this.saving || this.creating || this.loadError || this.jobId == null) return;
    const assigned = this.labels.some(item => item.id === label.id);
    if (assigned === add) return;
    this.saving = true;
    this.saveError = '';
    const request = add ? this.api.addWorkflowJobLabel(this.jobId, label.id)
      : this.api.removeWorkflowJobLabel(this.jobId, label.id);
    this.requests.add(request.subscribe({
      next: labels => { this.labels = labels; this.saving = false; },
      error: error => {
        this.saving = false;
        this.saveError = error?.message || this.translator.instant('workflowLabels.saveFailed');
      }
    }));
  }

  background(label: WorkflowLabel): string {
    return /^#[0-9a-fA-F]{6}$/.test(label.color || '') ? label.color : '#e9edf2';
  }

  foreground(label: WorkflowLabel): string {
    const hex = this.background(label).slice(1);
    const [r, g, b] = [0, 2, 4].map(offset => {
      const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
      return value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000000' : '#ffffff';
  }
}
