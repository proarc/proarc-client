export class TableItem {
  public pid: string;
  public timestamp: Date;
  public selected = false;
}

export class ColoredTableItem {
  public row_id: string;
  public selected = false;
}

export interface TreeTableItem extends ColoredTableItem {
  parentId?: number;
  level: number;
  expandable: boolean;
  expanded: boolean;
  childrenLoaded: boolean;
  hasChildren: boolean;
  loadingChildren: boolean;
  anyChild: boolean;
  children: ColoredTableItem[];
  hidden: boolean;
}