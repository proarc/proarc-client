import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { Task } from '../../../model/workflow.model';
import { WorkflowGroup } from '../../../model/workflow-group.model';
import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';

@Component({
  selector: 'app-workflow-job-group',
  imports: [FormsModule, TranslateModule, MatFormFieldModule, MatSelectModule],
  templateUrl: './workflow-job-group.component.html',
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
export class WorkflowJobGroupComponent implements OnChanges, OnDestroy {
  @Input({required: true}) task!: Task;
  @Output() assigned = new EventEmitter<Task>();
  groups: WorkflowGroup[] = [];
  loading = false;
  saving = false;
  loadFailed = false;
  saveFailed = false;
  selectedGroupId: number | null = null;
  private requests = new Subscription();

  constructor(private api: ApiService, private auth: AuthService, private translator: TranslateService) {}

  get canManage(): boolean { return this.auth.user?.wfCreateJobFunction === true; }
  get assigneeGroupId(): number | null { return this.task.assigneeGroupId ?? null; }
  get missingGroup(): boolean { return this.assigneeGroupId !== null && !this.groups.some(group => group.id === this.assigneeGroupId); }

  ngOnChanges(): void {
    this.requests.unsubscribe();
    this.requests = new Subscription();
    this.saving = false;
    this.saveFailed = false;
    this.selectedGroupId = this.assigneeGroupId;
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

  change(assigneeGroupId: number | null): void {
    if (!this.canManage || this.loading || this.saving || this.loadFailed || assigneeGroupId === this.assigneeGroupId) return;
    if (assigneeGroupId !== null && !this.groups.some(group => group.id === assigneeGroupId)) return;
    this.saving = true;
    this.saveFailed = false;
    this.requests.add(this.api.setWorkflowTaskGroup(this.task, assigneeGroupId).subscribe({
      next: saved => {
        this.saving = false;
        this.selectedGroupId = saved.assigneeGroupId ?? null;
        this.assigned.emit(saved);
      },
      error: () => {
        this.saving = false;
        this.saveFailed = true;
        this.selectedGroupId = this.assigneeGroupId;
      }
    }));
  }
}
