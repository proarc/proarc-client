export interface WorkflowGroup {
  id: number;
  timestamp: number;
  created?: string;
  modified?: string;
  label: string;
  hint?: string;
  note?: string;
}

export interface WorkflowGroupInput {
  label: string;
  hint: string;
  note: string;
}
