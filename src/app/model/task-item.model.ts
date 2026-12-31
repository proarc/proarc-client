import { TreeTableItem } from "./table-item.model";

/** A task record returned by the workflow API's TaskView schema. */
export interface TaskItem extends TreeTableItem {
  barcode?: string;
  closed?: boolean;
  created?: string;
  id?: number;
  jobId?: number;
  jobLabel?: string;
  modified?: string;
  note?: string;
  order?: number;
  ownerId?: number;
  ownerName?: string;
  priority?: number;
  profileHint?: string;
  profileLabel?: string;
  profileName?: string;
  signature?: string;
  state?: 'WAITING' | 'READY' | 'STARTED' | 'FINISHED' | 'CANCELED';
  timestamp?: number;
}
