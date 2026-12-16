import { Component, OnDestroy, OnInit } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { EMPTY, Subject, Subscription, combineLatest } from 'rxjs';
import { catchError, distinctUntilChanged, map, startWith, switchMap, tap } from 'rxjs/operators';
import { AppNotification, NotificationGroup } from '../../model/notification.model';
import { ApiService } from '../../services/api.service';
import { NotificationService } from '../../services/notification.service';
import { NotificationPreferencesComponent } from './notification-preferences.component';

@Component({
  selector: 'app-notifications',
  imports: [MatDialogModule, DatePipe, RouterModule, TranslateModule, MatButtonModule, MatIconModule, MatProgressBarModule],
  templateUrl: './notifications.component.html',
  styleUrl: './notifications.component.scss'
})
export class NotificationsComponent implements OnInit, OnDestroy {
  readonly groups: (NotificationGroup | null)[] = [null, 'komentarWf', 'obecnyChat', 'system'];
  readonly icons = {komentarWf: 'assignment', obecnyChat: 'chat', system: 'settings'};
  group: NotificationGroup | null = null;
  items: AppNotification[] = [];
  loading = false;
  loadFailed = false;
  readFailed = false;
  markingAll = false;
  bulkReadFailed = false;
  readingId: number | null = null;
  preferencesDialogOpen = false;
  private preferencesDialog: MatDialogRef<NotificationPreferencesComponent> | null = null;
  private refresh = new Subject<void>();
  private requests = new Subscription();

  constructor(private api: ApiService, private notifications: NotificationService,
    private router: Router, private route: ActivatedRoute, private dialog: MatDialog) {}

  ngOnInit(): void {
    const group = this.route.queryParamMap.pipe(
      map(params => {
        const value = params.get('group') as NotificationGroup;
        return this.groups.includes(value) ? value : null;
      }),
      distinctUntilChanged()
    );
    this.requests.add(combineLatest([group, this.refresh.pipe(startWith(undefined))]).pipe(
      tap(([value]) => {
        this.group = value;
        this.items = [];
        this.loading = true;
        this.loadFailed = false;
      }),
      switchMap(([value]) => this.api.getNotifications(value).pipe(
        catchError(() => {
          this.loading = false;
          this.loadFailed = true;
          return EMPTY;
        })
      ))
    ).subscribe(items => {
      this.items = items;
      this.loading = false;
      this.notifications.refreshCount();
    }));
  }

  ngOnDestroy(): void {
    this.preferencesDialog?.close();
    this.requests.unsubscribe();
  }

  openPreferences(): void {
    if (this.preferencesDialog) return;
    const dialog = this.dialog.open(NotificationPreferencesComponent, {
      id: 'notification-preferences-dialog',
      width: '520px',
      maxWidth: 'calc(100vw - 32px)',
      ariaLabelledBy: 'notification-preferences-title',
      autoFocus: 'dialog',
      restoreFocus: true
    });
    this.preferencesDialog = dialog;
    this.preferencesDialogOpen = true;
    this.requests.add(dialog.afterClosed().subscribe(() => {
      this.preferencesDialog = null;
      this.preferencesDialogOpen = false;
    }));
  }

  load(): void {
    if (this.markingAll || this.readingId !== null) return;
    this.refresh.next();
  }

  get hasUnread(): boolean { return this.items.some(item => item.state === 'UNREAD'); }

  markAllRead(): void {
    if (this.loading || this.loadFailed || this.markingAll || this.readingId !== null || !this.hasUnread) return;
    this.markingAll = true;
    this.bulkReadFailed = false;
    this.requests.add(this.api.markAllNotificationsRead(this.group).subscribe({
      next: () => {
        this.markingAll = false;
        this.notifications.refreshCount();
        this.load();
      },
      error: () => {
        this.markingAll = false;
        this.bulkReadFailed = true;
      }
    }));
  }

  selectGroup(group: NotificationGroup | null): void {
    if (this.markingAll || this.readingId !== null) return;
    this.router.navigate([], {relativeTo: this.route, queryParams: {group}, queryParamsHandling: 'merge'});
  }

  itemGroup(item: AppNotification): NotificationGroup | null {
    return item.group ?? (item.jobId != null ? 'komentarWf' : null);
  }

  canOpen(item: AppNotification): boolean {
    const group = this.itemGroup(item);
    return group === 'komentarWf' && item.jobId != null || group === 'obecnyChat';
  }

  markRead(item: AppNotification, open = false): void {
    if (this.loading || this.markingAll || this.readingId !== null) return;
    const navigate = () => {
      if (!open) return;
      const group = this.itemGroup(item);
      const options = item.conversationId != null ? {queryParams: {conversationId: item.conversationId}} : {};
      if (group === 'komentarWf' && item.jobId != null) {
        this.router.navigate(['/workflow2', item.jobId], options);
      } else if (group === 'obecnyChat') {
        this.router.navigate(['/chat'], options);
      }
    };
    if (item.state === 'READ') {
      navigate();
      return;
    }
    this.readFailed = false;
    this.readingId = item.id;
    this.requests.add(this.api.markNotificationRead(item.id).subscribe({
      next: () => {
        item.state = 'READ';
        this.readingId = null;
        this.notifications.refreshCount();
        navigate();
      },
      error: () => { this.readingId = null; this.readFailed = true; }
    }));
  }
}
