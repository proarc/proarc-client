import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { Subscription } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { NotificationPreferences } from '../../model/notification-preferences.model';

@Component({
  selector: 'app-notification-preferences',
  imports: [FormsModule, TranslateModule, MatButtonModule, MatDialogModule],
  templateUrl: './notification-preferences.component.html',
  styleUrl: './notification-preferences.component.scss'
})
export class NotificationPreferencesComponent implements OnInit, OnDestroy {
  loading = false;
  saving = false;
  loaded = false;
  loadFailed = false;
  saveFailed = false;
  saved = false;
  preferences: NotificationPreferences = {komentarWf: true, obecnyChat: true, system: true};
  private original = {...this.preferences};
  private requests = new Subscription();

  constructor(private api: ApiService, private dialogRef: MatDialogRef<NotificationPreferencesComponent>) {}

  ngOnInit(): void { this.load(); }

  ngOnDestroy(): void { this.requests.unsubscribe(); }

  close(): void {
    if (!this.saving) this.dialogRef.close();
  }

  load(): void {
    if (this.loading || this.saving) return;
    this.loading = true;
    this.loadFailed = false;
    this.requests.add(this.api.getNotificationPreferences().subscribe({
      next: preferences => {
        this.preferences = {...preferences};
        this.original = {...preferences};
        this.loaded = true;
        this.loading = false;
      },
      error: () => { this.loading = false; this.loadFailed = true; }
    }));
  }

  get dirty(): boolean {
    return this.preferences.komentarWf !== this.original.komentarWf
      || this.preferences.obecnyChat !== this.original.obecnyChat;
  }

  changed(): void { this.saved = false; this.saveFailed = false; }

  save(): void {
    if (!this.loaded || this.loading || this.saving || !this.dirty) return;
    this.saving = true;
    this.dialogRef.disableClose = true;
    this.saveFailed = this.saved = false;
    this.requests.add(this.api.saveNotificationPreferences({komentarWf: this.preferences.komentarWf, obecnyChat: this.preferences.obecnyChat}).subscribe({
      next: preferences => {
        this.preferences = {...preferences};
        this.original = {...preferences};
        this.saving = false;
        this.dialogRef.disableClose = false;
        this.saved = true;
      },
      error: () => { this.saving = false; this.dialogRef.disableClose = false; this.saveFailed = true; }
    }));
  }
}
