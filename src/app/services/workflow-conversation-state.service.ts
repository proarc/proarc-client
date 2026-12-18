import { Injectable } from '@angular/core';
import { from, Observable } from 'rxjs';
import { map, mergeMap, tap, toArray } from 'rxjs/operators';
import { ApiService } from './api.service';
import { NotificationService } from './notification.service';

@Injectable({providedIn: 'root'})
export class WorkflowConversationStateService {
  // Keep drafts for this application session, separated by user and job.
  private drafts = new Map<string, string>();

  constructor(private api: ApiService, private notifications: NotificationService) {}

  getDraft(userId: number, jobId: number): string {
    return this.drafts.get(userId + ':' + jobId) ?? '';
  }

  setDraft(userId: number, jobId: number, text: string): void {
    const key = userId + ':' + jobId;
    if (text) this.drafts.set(key, text);
    else this.drafts.delete(key);
  }

  private unread(jobId: number) {
    return this.api.getNotifications('komentarWf', 'UNREAD').pipe(
      map(items => items.filter(item => item.jobId === jobId && item.state === 'UNREAD'
        && item.conversationId != null))
    );
  }

  unreadCount(jobId: number): Observable<number> {
    return this.unread(jobId).pipe(map(items => new Set(items.map(item => item.conversationId)).size));
  }

  markLoadedRead(jobId: number, messageIds: number[]): Observable<void> {
    const loaded = new Set(messageIds);
    return this.unread(jobId).pipe(
      mergeMap(items => from(items.filter(item => loaded.has(item.conversationId)))),
      mergeMap(item => this.api.markNotificationRead(item.id).pipe(
        tap(read => { if (read) this.notifications.refreshCount(); })
      ), 4),
      toArray(),
      map((): void => undefined)
    );
  }
}
