export interface WorkflowLabel {
  id: number;
  timestamp: number;
  created?: string;
  modified?: string;
  label: string;
  hint?: string;
  color?: string;
}

export interface WorkflowLabelInput {
  label: string;
  hint: string;
  color: string;
}
