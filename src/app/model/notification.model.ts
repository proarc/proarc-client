export type NotificationGroup = 'komentarWf' | 'obecnyChat' | 'system';

export interface AppNotification {
  group?: NotificationGroup;
  id: number;
  timestamp: number | string;
  state: 'UNREAD' | 'READ';
  label: string;
  jobId?: number | null;
  userId: number;
  conversationId?: number | null;
}
