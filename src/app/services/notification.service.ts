import { Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, merge, Subject, timer } from 'rxjs';
import { catchError, distinctUntilChanged, map, switchMap } from 'rxjs/operators';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';

@Injectable({providedIn: 'root'})
export class NotificationService {
  readonly unreadCount = signal(0);
  private refresh = new Subject<void>();

  constructor(private api: ApiService, private auth: AuthService) {
    // The existing authentication service exposes the current user as a plain property.
    timer(0, 1000).pipe(
      map(() => this.auth.user?.userId ?? null),
      distinctUntilChanged(),
      switchMap(userId => {
        this.unreadCount.set(0);
        if (userId === null) return EMPTY;
        return merge(timer(0, 30000), this.refresh).pipe(
          switchMap(() => this.api.getUnreadNotificationCount().pipe(catchError(() => EMPTY)))
        );
      }),
      takeUntilDestroyed()
    ).subscribe(count => this.unreadCount.set(count));
  }

  refreshCount(): void { this.refresh.next(); }
}
