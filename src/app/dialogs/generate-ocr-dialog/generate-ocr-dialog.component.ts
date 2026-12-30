import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { TranslateModule } from '@ngx-translate/core';
import { OcrSelectionComponent } from '../../components/ocr-selection/ocr-selection.component';
import { OcrOptions } from '../../model/ocr-options.model';

@Component({
  selector: 'app-generate-ocr-dialog',
  imports: [FormsModule, MatButtonModule, MatCheckboxModule, MatDialogModule, TranslateModule, OcrSelectionComponent],
  templateUrl: './generate-ocr-dialog.component.html'
})
export class GenerateOcrDialogComponent {
  selection: OcrOptions = {};
  valid = true;
  nightOnly = false;

  constructor(private dialogRef: MatDialogRef<GenerateOcrDialogComponent, OcrOptions>) { }

  schedule() {
    if (this.valid) this.dialogRef.close({...this.selection, nightOnly: this.nightOnly});
  }
}
