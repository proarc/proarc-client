import { Component, Inject, OnDestroy } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { WorkflowMilestone } from '../../model/workflow-milestone.model';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { UserSettings } from '../../shared/user-settings';

@Component({
  selector: 'app-edit-workflow-milestone-dialog',
  imports: [FormsModule, TranslateModule, MatButtonModule, MatDialogModule,
    MatFormFieldModule, MatInputModule, MatProgressBarModule],
  templateUrl: './edit-workflow-milestone-dialog.component.html',
  styles: ['.fields { display: flex; flex-direction: column; gap: .5rem; padding-top: .5rem; }']
})
export class EditWorkflowMilestoneDialogComponent implements OnDestroy {
  label = '';
  hint = '';
  dueDate = '';
  saving = false;
  error = '';
  private requests = new Subscription();

  constructor(@Inject(MAT_DIALOG_DATA) public item: WorkflowMilestone | null,
    private dialogRef: MatDialogRef<EditWorkflowMilestoneDialogComponent>,
    private api: ApiService, private auth: AuthService,
    private translator: TranslateService, public settings: UserSettings) {
    this.fill(item);
  }

  private fill(item: WorkflowMilestone | null): void {
    this.label = item?.label || '';
    this.hint = item?.hint || '';
    this.dueDate = item?.dueDate || '';
  }

  get validDate(): boolean {
    if (!this.dueDate) return true;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(this.dueDate)) return false;
    const date = new Date(this.dueDate + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === this.dueDate;
  }

  save(form: NgForm): void {
    if (this.saving || form.invalid || !this.label.trim() || this.label.trim().length > 2000
        || !this.validDate || !this.auth.user?.wfCreateJobFunction) return;
    this.saving = true;
    this.dialogRef.disableClose = true;
    this.error = '';
    const value = {label: this.label.trim(), hint: this.hint, dueDate: this.dueDate};
    const request = this.item
      ? this.api.updateWorkflowMilestone(this.item, value) : this.api.createWorkflowMilestone(value);
    this.requests.add(request.subscribe({
      next: items => this.dialogRef.close(items[0]),
      error: error => this.failed(error)
    }));
  }

  reload(): void {
    if (!this.item || this.saving) return;
    this.saving = true;
    this.dialogRef.disableClose = true;
    this.requests.add(this.api.getWorkflowMilestones(this.item.id).subscribe({
      next: items => {
        this.item = items[0];
        this.fill(this.item);
        this.saving = false;
        this.dialogRef.disableClose = false;
        this.error = '';
      },
      error: error => this.failed(error)
    }));
  }

  private failed(error: any): void {
    this.saving = false;
    this.dialogRef.disableClose = false;
    this.error = error?.message || this.translator.instant('workflowMilestones.saveFailed');
  }

  ngOnDestroy(): void { this.requests.unsubscribe(); }
}
