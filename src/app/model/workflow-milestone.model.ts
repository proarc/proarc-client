export interface WorkflowMilestone {
  id: number;
  timestamp: number;
  created?: string;
  modified?: string;
  label: string;
  hint?: string | null;
  dueDate?: string | null;
}

export interface WorkflowMilestoneInput {
  label: string;
  hint: string;
  dueDate: string;
}

/** Basic Job returned by milestones/jobs, without task and material projections. */
export interface WorkflowMilestoneJob {
  id: number;
  label: string;
  state: string;
  priority: number;
  timestamp: number;
  milestoneId?: number | null;
}
