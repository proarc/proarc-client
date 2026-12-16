export interface WorkflowConversation {
  id: number;
  created: number | string;
  comment: string;
  jobId: number | null;
  userId: number;
}
