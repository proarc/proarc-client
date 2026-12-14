import { Component, Inject } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { WorkflowLabel } from '../../model/workflow-label.model';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { UserSettings } from '../../shared/user-settings';

@Component({
  selector: 'app-edit-workflow-label-dialog',
  imports: [FormsModule, TranslateModule, MatButtonModule, MatDialogModule,
    MatFormFieldModule, MatInputModule, MatProgressBarModule],
  templateUrl: './edit-workflow-label-dialog.component.html',
  styles: ['.fields { display: flex; flex-direction: column; gap: .5rem; padding-top: .5rem; } .color-row { display: flex; align-items: center; gap: 1rem; } .color-row mat-form-field { flex: 1; } input[type=color] { width: 3rem; height: 2.5rem; }']
})
export class EditWorkflowLabelDialogComponent {
  label: string;
  hint: string;
  color: string;
  saving = false;
  error = '';

  constructor(@Inject(MAT_DIALOG_DATA) public item: WorkflowLabel | null,
    private dialogRef: MatDialogRef<EditWorkflowLabelDialogComponent>,
    private api: ApiService, private auth: AuthService,
    private translator: TranslateService, public settings: UserSettings) {
    this.label = item?.label || '';
    this.hint = item?.hint || '';
    this.color = item?.color || '';
  }

  get validColor(): boolean { return /^#[0-9a-fA-F]{6}$/.test(this.color); }

  save(form: NgForm): void {
    if (this.saving || form.invalid || !this.label.trim() || this.label.trim().length > 2000
        || (this.color && !this.validColor) || !this.auth.user?.wfCreateJobFunction) return;
    this.saving = true;
    this.dialogRef.disableClose = true;
    this.error = '';
    const value = {label: this.label.trim(), hint: this.hint, color: this.color};
    const request = this.item
      ? this.api.updateWorkflowLabel(this.item, value) : this.api.createWorkflowLabel(value);
    request.subscribe({
      next: labels => this.dialogRef.close(labels[0]),
      error: error => {
        this.saving = false;
        this.dialogRef.disableClose = false;
        this.error = error?.message || this.translator.instant('workflowLabels.saveFailed');
      }
    });
  }
}
