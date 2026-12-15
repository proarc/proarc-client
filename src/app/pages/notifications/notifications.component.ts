import { Component, OnDestroy, OnInit } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Subscription } from 'rxjs';
import { AppNotification } from '../../model/notification.model';
import { ApiService } from '../../services/api.service';
import { NotificationService } from '../../services/notification.service';

@Component({
  selector: 'app-notifications',
  imports: [DatePipe, RouterModule, TranslateModule, MatButtonModule, MatIconModule, MatProgressBarModule],
  templateUrl: './notifications.component.html',
  styleUrl: './notifications.component.scss'
})
export class NotificationsComponent implements OnInit, OnDestroy {
  items: AppNotification[] = [];
  loading = false;
  loadFailed = false;
  readFailed = false;
  readingId: number | null = null;
  private requests = new Subscription();

  constructor(private api: ApiService, private notifications: NotificationService, private router: Router) {}

  ngOnInit(): void { this.load(); }
  ngOnDestroy(): void { this.requests.unsubscribe(); }

  load(): void {
    if (this.loading || this.readingId !== null) return;
    this.loading = true;
    this.loadFailed = false;
    this.requests.add(this.api.getNotifications().subscribe({
      next: items => {
        this.items = items;
        this.loading = false;
        this.notifications.refreshCount();
      },
      error: () => { this.loading = false; this.loadFailed = true; }
    }));
  }

  markRead(item: AppNotification, openJob = false): void {
    if (this.loading || this.readingId !== null) return;
    const navigate = () => {
      if (openJob && item.jobId != null) this.router.navigate(['/workflow2', item.jobId]);
    };
    if (item.state === 'READ') {
      navigate();
      return;
    }
    this.readFailed = false;
    this.readingId = item.id;
    this.requests.add(this.api.markNotificationRead(item.id).subscribe({
      next: () => {
        // The API also returns false when another tab has already marked the message read.
        item.state = 'READ';
        this.readingId = null;
        this.notifications.refreshCount();
        navigate();
      },
      error: () => { this.readingId = null; this.readFailed = true; }
    }));
  }
}
