export interface AppNotification {
  id: number;
  timestamp: number | string;
  state: 'UNREAD' | 'READ';
  label: string;
  jobId?: number | null;
  userId: number;
  conversationId?: number | null;
}
