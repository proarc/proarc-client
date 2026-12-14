import { Component, Inject } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { WorkflowGroup } from '../../model/workflow-group.model';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { UserSettings } from '../../shared/user-settings';

@Component({
  selector: 'app-edit-workflow-group-dialog',
  imports: [FormsModule, TranslateModule, MatButtonModule, MatDialogModule,
    MatFormFieldModule, MatInputModule, MatProgressBarModule],
  templateUrl: './edit-workflow-group-dialog.component.html',
  styles: ['.fields { display: flex; flex-direction: column; gap: .5rem; padding-top: .5rem; }']
})
export class EditWorkflowGroupDialogComponent {
  label: string;
  hint: string;
  note: string;
  saving = false;
  error = '';

  constructor(@Inject(MAT_DIALOG_DATA) public item: WorkflowGroup | null,
    private dialogRef: MatDialogRef<EditWorkflowGroupDialogComponent>,
    private api: ApiService, private auth: AuthService,
    private translator: TranslateService, public settings: UserSettings) {
    this.label = item?.label || '';
    this.hint = item?.hint || '';
    this.note = item?.note || '';
  }

  save(form: NgForm): void {
    if (this.saving || form.invalid || !this.label.trim() || this.label.trim().length > 2000
        || !this.auth.user?.wfCreateJobFunction) return;
    this.saving = true;
    this.dialogRef.disableClose = true;
    this.error = '';
    const value = {label: this.label.trim(), hint: this.hint, note: this.note};
    const request = this.item
      ? this.api.updateWorkflowGroup(this.item, value) : this.api.createWorkflowGroup(value);
    request.subscribe({
      next: labels => this.dialogRef.close(labels[0]),
      error: error => {
        this.saving = false;
        this.dialogRef.disableClose = false;
        this.error = error?.message || this.translator.instant('workflowGroups.saveFailed');
      }
    });
  }
}
