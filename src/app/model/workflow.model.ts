export interface WorkFlowProfileSubjob {
  disabled: boolean,
  hint: string,
  name: string,
  title: string
}

export interface WorkFlowMaterial {
  id: number,
  jobId: number,
  label: string,
  name: string,
  pid?: string,
  profileLabel: string,
  type: string
}

export class WorkFlow {
  groupId?: number | null;
  milestoneId?: number | null;
  barcode: string;
  created: Date;
  field001: string;
  financed: string;
  id: number;
  label: string;
  model: string;
  modified: Date;
  note: string;
  ownerId: number;
  ownerName: string;
  pid: string;
  priority: number;
  profileHint: string;
  profileLabel: string;
  profileName: string;
  rawPath: string;
  sigla: string;
  signature: string;
  state: string;
  taskDate: Date
  nextTaskId: string;
  nextTaskRecordId?: number;
  nextTaskHint: string;
  nextTaskLabel: string;
  taskHint: string;
  taskLabel: string;
  taskName: string;
  taskUser: string;
  taskUsername: string;
  timestamp: Date
  year: string;

  // multiple selection
  selected: boolean;

  // properties of tree view
  parentId?: number;
  level: number;
  expandable: boolean;
  expanded: boolean;
  childrenLoaded: boolean;
  hasChildren: boolean;
  loadingChildren: boolean;
  anyChild: boolean;
  children: WorkFlow[];
  hidden: boolean;
}

export interface Task {
  assigneeUserId?: number | null;
  assigneeGroupId?: number | null;
  closed: boolean;
  created: Date;
  id: number;
  jobId: number;
  jobLabel: string;
  modified: Date;
  order: number;
  ownerId: number;
  ownerName: string;
  priority: number;
  profileHint: string;
  profileLabel: string;
  profileName: string;
  note: string;
  signature: string;
  barcode: string;
  state: string;
  timestamp: number;

  parameters?: any;

  selected: boolean;
}

export interface TreeWorkFlow extends WorkFlow {
  path?: string;
  parentPid?: string;
  level: number;
  expandable: boolean;
  expanded: boolean;
  childrenLoaded: boolean;
  loadingChildren: boolean;
  anyChild: boolean;
  children: TreeWorkFlow[];
  hidden: boolean;
}

export class WorkFlowProfile {
  disabled: boolean;
  hint: string;
  models: { disabled: boolean, name: string, title: string }[];
  name: string;
  subjob: WorkFlowProfileSubjob[];
  task: { disabled: boolean, hint: string, name: string, title: string }[];
  title: string;
}
