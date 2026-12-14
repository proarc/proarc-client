import { CommonModule } from '@angular/common';
import { Component, effect, input, output, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatTable, MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

import { ResizecolDirective } from '../../resizecol.directive';
import { DocumentItem, TreeDocumentItem } from '../../model/documentItem.model';
import { MatDialog } from '@angular/material/dialog';
import { Router, ActivatedRoute } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { UIService } from '../../services/ui.service';
import { Configuration } from '../../shared/configuration';
import { UserSettings, UserSettingsService } from '../../shared/user-settings';
import { Batch } from '../../model/batch.model';
import { ModelTemplate } from '../../model/modelTemplate';
import { ColumnsSettingsDialogComponent } from '../../dialogs/columns-settings-dialog/columns-settings-dialog.component';
import { LayoutService } from '../../services/layout-service';
import { TreeWorkFlow } from '../../model/workflow.model';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-user-tree-table',
  imports: [CommonModule, TranslateModule, FormsModule,
    MatFormFieldModule, MatIconModule, MatButtonModule, MatProgressBarModule,
    MatInputModule, MatSelectModule, MatTooltipModule,
    MatMenuModule, MatPaginatorModule,
    MatTableModule, MatSortModule, ResizecolDirective],
  templateUrl: './user-tree-table.component.html',
  styleUrl: './user-tree-table.component.scss'
})
export class UserTreeTableComponent {

  type = input<string>('TreeDocumentItem'); // TreeDocumentItem || TreeWorkFlow
  // rootTreeItem = input<TreeDocumentItem | TreeWorkFlow>();
  // treePath = input<string[]>();
  initData = input.required<{ rootTreeItem: TreeDocumentItem | TreeWorkFlow, treePath: string[] }>();
  inSearch = input<boolean>(false);
  container = input<string>('');
  multiSelect = input<boolean>(false);
  expandOnSelection = input<boolean>(true);

  sortable = input<boolean>();
  sortBy = output<Sort>();
  sortField: string;
  sortAsc: boolean;
  // sort: Sort = { active: 'created', direction: 'desc' };

  treeInfo = output<{ tree_info: { [model: string]: number }, batchInfo: any }>();
  onSelectTreeItem = output<{
    path: string,
    item: TreeDocumentItem | TreeWorkFlow,
    event?: MouseEvent,
    selectedItems?: (TreeDocumentItem | TreeWorkFlow)[],
    visibleItems?: (TreeDocumentItem | TreeWorkFlow)[]
  }>();
  onTreeItemsChanged = output<(TreeDocumentItem | TreeWorkFlow)[]>();

  @ViewChild('treeTable') treeTable: MatTable<any>;
  loadingTree: boolean;

  treeColumnsSizes: { [key: string]: string } = {};
  treeColumns: string[] = [];
  treeItems: TreeDocumentItem[] = [];
  worflowTreeItems: TreeWorkFlow[] = [];
  visibleTreeItems: (TreeDocumentItem | TreeWorkFlow)[] = [];
  selectedTreeItem: TreeDocumentItem | TreeWorkFlow;
  startShiftClickIdxTree: number;
  lastClickIdxTree: number;
  totalSelectedTree: number;
  treeMaxLevel = 0;

  columnTypes: { [field: string]: string } = {};
  //lists: { [field: string]: { code: string, value: string }[] } = {};
  lists = input<{ [field: string]: { code: string, value: string }[] }>({});
  prefixes: { [field: string]: string } = {};
  statuses = [
    "undefined",
    "new",
    "assign",
    "connected",
    "processing",
    "described",
    "exported"];

    currentTreePath: string = '';


  subscriptions: Subscription[] = [];

  constructor(private api: ApiService,
    private translator: TranslateService,
    public settings: UserSettings,
    public settingsService: UserSettingsService,
    public auth: AuthService,
    private dialog: MatDialog,
    private router: Router,
    private route: ActivatedRoute,
    public config: Configuration,
    public ui: UIService,
    private layout: LayoutService
  ) {

    effect(() => {
      const initData = this.initData();
      const newTreePath = initData.treePath.join('/');
      if (initData && (this.currentTreePath !== newTreePath || this.visibleTreeItems.length === 0)) {
        this.generateTree(initData.treePath, initData.rootTreeItem);
        this.currentTreePath = newTreePath;
      }

    });
  }

  ngOnDestroy() {
    this.subscriptions.forEach(s => s.unsubscribe());
  }

  ngOnInit() {
    this.setSelectedTreeColumns();
    this.subscriptions.push(this.layout.shouldRefreshSelectedItem().subscribe(() => {
      const initData = this.initData();
      if (initData) {
        this.generateTree(this.currentTreePath.split('/'), initData.rootTreeItem);
      }
    }));
  }

  treeItemPath(item: TreeDocumentItem): string {
    let path = item.pid;
    if (item.parentPid && item.parentPid !== item.pid) {
      const p = this.treeItems.find(i => i.pid === item.parentPid);
      if (p) {
        path = this.treeItemPath(p) + '/' + path;
      }

    }
    return path;
  }

  treeRowId(item: TreeDocumentItem | TreeWorkFlow): string {
    return this.type() === 'TreeWorkFlow' ? (item as TreeWorkFlow).id + '' : item.pid;
  }

  generateTree(path: string[], root: TreeDocumentItem | TreeWorkFlow) {
    this.treeItems = [];
    this.worflowTreeItems = [];
    this.visibleTreeItems = [];
    if (!root) {
      return;
    }
    root.level = 0;
    root.hidden = false;
    root.expanded = false;
    root.childrenLoaded = false;
    if (this.type() === 'TreeWorkFlow') {
      this.worflowTreeItems = [root as TreeWorkFlow];
    } else {
      this.treeItems = [root as TreeDocumentItem];
    }
    this.refreshVisibleTreeItems();

    const allowedAsString: string = ModelTemplate.allowedChildrenForModel(this.config.models, root.model).join(',');
    const canHavePages = allowedAsString.includes('page');
    if (path.length > 1) {
      this.expandTreeUntilSelected(root, path.slice(1), 0);
    } else if (this.expandOnSelection() && (this.settings.searchExpandTree || !canHavePages)) {
      this.getTreeItems(root, true);
    }
  }

  setColumns() {
    const dialogRef = this.dialog.open(ColumnsSettingsDialogComponent, {
      id: 'ColumnsSettingsDialogComponent',
      data: {
        colsSettingsName: this.type() === 'TreeWorkFlow' ? 'columnsWorkFlow' : 'columnsSearchTree',
        model: null,
      },
      width: '600px',
      panelClass: ['app-dialog-columns-settings', 'app-form-view-' + this.settings.appearance]
    });
    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        this.setSelectedTreeColumns();
      }
    });
  }

  listValue(field: string, code: string) {
    if (!this.lists()[field]) {
      return code;
    }
    const el = this.lists()[field].find(el => el.code === code + '');
    return el ? el.value : code;
  }

  getList(f: string): { code: string, value: string }[] {
    switch (f) {
      case 'status': return this.statuses.map((p: string) => { return { code: p, value: this.translator.instant('editor.atm.statuses.' + p) } });
      case 'model': return this.config.models.map((p: string) => { return { code: p, value: this.translator.instant('model.' + p) } });
      default: return this.lists()[f];
    }
  }

  ltpStatusLabel(value: string | string[]): string {
    if (Array.isArray(value)) {
      return value.map(status => this.ltpStatusLabel(status)).join(', ');
    }
    if (!value) {
      return '';
    }
    const [provider, state] = value.split(':');
    if (!state) {
      return value;
    }
    const key = 'ltp.states.' + state;
    const translated = this.translator.instant(key);
    return `${provider.toUpperCase()}: ${translated === key ? state : translated}`;
  }

  columnType(f: string) {
    if (this.type() === 'TreeWorkFlow') {
      return this.settings.columnsWorkFlow.find(c => c.field === f).type;
    } else {
      return this.settings.columnsSearch.find(c => c.field === f).type;
    }

  }

  prefixByType(f: string): string {
    switch (f) {
      case 'status': return 'editor.atm.statuses.';
      case 'model': return 'model.';
      default: return '';
    }
  }

  initSelectedColumns() {
    this.setSelectedTreeColumns();
  }


  setSelectedTreeColumns() {
    if (this.type() === 'TreeWorkFlow') {
      this.treeColumns = this.settings.columnsWorkFlow.filter(c => c.selected).map(c => c.field);
    } else {
      this.treeColumns = this.settings.columnsSearchTree.filter(c => c.selected).map(c => c.field);
    }
    this.treeColumns.forEach(c => {

      if (this.columnType(c) === 'list') {
        if (!this.lists()[c]) {
          this.lists()[c] = this.getList(c);
        }
      }
      this.columnTypes[c] = this.columnType(c);
      this.prefixes[c] = this.prefixByType(c);

    });
    this.setTreeColumnsWith();
  }

  setTreeColumnsWith() {
    this.treeColumnsSizes = {};

    if (this.type() === 'TreeWorkFlow') {
      this.settings.columnsWorkFlow.forEach((c: any) => {
        this.treeColumnsSizes[c.field] = c.width + 'px';
      });
    } else {
      this.settings.columnsSearchTree.forEach((c: any) => {
        this.treeColumnsSizes[c.field] = c.width + 'px';
      });
    }
  }

  saveTreeColumnsSizes(e: any, field?: string) {
    this.treeColumnsSizes[field] = e + 'px';

    if (this.type() === 'TreeWorkFlow') {

      this.settings.columnsWorkFlow.forEach((c: any) => {
        c.width = parseInt(this.treeColumnsSizes[c.field]);
      });
    } else {
      this.settings.columnsSearchTree.forEach((c: any) => {
        c.width = parseInt(this.treeColumnsSizes[c.field]);
      });
    }


    this.settingsService.save();

  }

  toggleTree(event: any, treeItem: TreeDocumentItem | TreeWorkFlow) {
    event.stopPropagation();
    event.preventDefault();
    if (!treeItem.expanded) {
      treeItem.expanded = true;
      if (!treeItem.childrenLoaded) {
        this.getTreeItems(treeItem, true);
      }
    } else {
      treeItem.expanded = false;
    }

    if (this.type() === 'TreeWorkFlow') {
      this.setToHiddenWorkFlow(treeItem as TreeWorkFlow, this.worflowTreeItems.indexOf(<TreeWorkFlow>treeItem));
    } else {
      this.setToHidden(<TreeDocumentItem>treeItem, this.treeItems.indexOf(<TreeDocumentItem>treeItem));
    }


    this.refreshVisibleTreeItems();
  }

  setToHidden(treeItem: TreeDocumentItem, idx: number) {
    for (let i = idx; i < this.treeItems.length; i++) {
      const j = this.treeItems[i]
      if (j.parentPid === treeItem.pid) {
        j.hidden = !treeItem.expanded || treeItem.hidden;
        this.setToHidden(j, i)
      }
    }
  }

  setToHiddenWorkFlow(treeItem: TreeWorkFlow, idx: number) {
    for (let i = idx; i < this.worflowTreeItems.length; i++) {
      const j = this.worflowTreeItems[i]
      if (j.parentId === treeItem.id) {
        j.hidden = !treeItem.expanded || treeItem.hidden;
        this.setToHiddenWorkFlow(j, i)
      }
    }
  }

  refreshVisibleTreeItems() {
    if (this.type() === 'TreeWorkFlow') {
      this.visibleTreeItems = this.worflowTreeItems.filter(j => !j.hidden);
    } else {
      this.visibleTreeItems = this.treeItems.filter(j => !j.hidden);
    }

    if (this.treeTable) {
      this.treeTable.renderRows();
    }
  }

  getTreeItems(treeItem: TreeDocumentItem | TreeWorkFlow, getInfo: boolean, callback?: Function) {
    if (this.type() === 'TreeWorkFlow') {
      this.getWorkFlowItems(treeItem as TreeWorkFlow);
    } else {
      this.getDocumentItems(treeItem as TreeDocumentItem, getInfo, callback);
    }
  }

  getWorkFlowItems(treeItem: TreeWorkFlow) {
    let params = '?parentId=' + treeItem.id;
    // params += '&_sortBy=' + (this.sort.direction === 'desc' ? '-' : '') + this.sort.active;
    params += '&_sortBy=' + (this.sortAsc ? '' : '-') + this.sortField;

    this.api.getWorkflow(params).subscribe((resp: any) => {
      if (resp['response'].errors) {
        this.ui.showErrorDialogFromObject(resp['response'].errors);
        return;
      }

      treeItem.expanded = true;
      treeItem.childrenLoaded = true;

      const idx = this.worflowTreeItems.findIndex(j => j.id === treeItem.id) + 1;
      const children: TreeWorkFlow[] = resp.response.data
      const treeChildren: TreeWorkFlow[] = children.map(c => {
        const ti: TreeWorkFlow = <TreeWorkFlow>c;
        ti.level = treeItem.level + 1;
        ti.expandable = true;
        ti.parentId = treeItem.id;
        ti.path = treeItem.path ? (treeItem.path + '/' + c.pid) : (treeItem.pid + '/' + c.pid);
        return ti;
      });

      if (children.length > 0) {
        this.treeMaxLevel = Math.max(treeItem.level + 1, this.treeMaxLevel);
      }

      this.worflowTreeItems.splice(idx, 0, ...treeChildren);

      this.refreshVisibleTreeItems();
      this.loadingTree = false;
      this.onTreeItemsChanged.emit(this.worflowTreeItems);
    });
  }

  getDocumentItems(treeItem: TreeDocumentItem | TreeWorkFlow, getInfo: boolean, callback?: Function) {
    this.loadingTree = true;

    this.api.getRelations(treeItem.pid).subscribe((children: DocumentItem[]) => {

      treeItem.expanded = true;
      treeItem.childrenLoaded = true;

      const idx = this.treeItems.findIndex(j => j.pid === treeItem.pid) + 1;

      const treeChildren: TreeDocumentItem[] = children.map(c => {
        const ti: TreeDocumentItem = <TreeDocumentItem>c;
        ti.level = treeItem.level + 1;
        ti.expandable = true;
        ti.parentPid = treeItem.pid;
        ti.path = treeItem.path ? (treeItem.path + '/' + c.pid) : (treeItem.pid + '/' + c.pid);
        return ti;
      });

      if (children.length > 0) {
        this.treeMaxLevel = Math.max(treeItem.level + 1, this.treeMaxLevel);
      }

      this.treeItems.splice(idx, 0, ...treeChildren);

      this.refreshVisibleTreeItems();
      this.loadingTree = false;
      this.onTreeItemsChanged.emit(this.treeItems);
      if (getInfo) {
        this.getTreeInfo(treeItem as TreeDocumentItem);
      }
      if (callback) {
        callback(treeChildren)
      }
    });

  }

  getTreeInfo(treeItem: TreeDocumentItem) {
    const tree_info: { [model: string]: number } = {};
    let batchInfo: any = null;
    this.treeItems.filter(ti => ti.parentPid === treeItem.pid).forEach(t => {
      if (tree_info[t.model]) {
        tree_info[t.model]++;
      } else {
        tree_info[t.model] = 1;
      }
    });

    let params: any = {
      description: treeItem.pid,
    };

    this.api.getImportBatches(params).subscribe((resp: any) => {
      const batches = resp.data.map((d: any) => Batch.fromJson(d));
      if (batches.length > 0 && batches[0].failure) {
        batchInfo = batches[0].failure
      }
    });

    this.treeInfo.emit({ tree_info, batchInfo });
  }

  openTreeItem(event: MouseEvent, treeItem: TreeDocumentItem) {
    if (this.type() !== 'TreeWorkFlow') {
      this.router.navigate(['/repository', treeItem.pid]);
    }
  }

  selectTreeItem(event: MouseEvent, treeItem: TreeDocumentItem, idx: number) {
    if (event && (event.metaKey || event.ctrlKey)) {
      treeItem.selected = !treeItem.selected;
      this.startShiftClickIdxTree = idx;
    } else if (event && event.shiftKey) {
      if (this.startShiftClickIdxTree > -1) {
        const oldFrom = Math.min(this.startShiftClickIdxTree, this.lastClickIdxTree);
        const oldTo = Math.max(this.startShiftClickIdxTree, this.lastClickIdxTree);
        for (let i = oldFrom; i <= oldTo; i++) {
          this.visibleTreeItems[i].selected = false;
        }
        const from = Math.min(this.startShiftClickIdxTree, idx);
        const to = Math.max(this.startShiftClickIdxTree, idx);
        for (let i = from; i <= to; i++) {
          this.visibleTreeItems[i].selected = true;
        }
      } else {
        // nic neni.
        this.visibleTreeItems.forEach(i => i.selected = false);
        treeItem.selected = true;
        this.startShiftClickIdxTree = idx;
      }
      window.getSelection().empty();
    } else {
      this.visibleTreeItems.forEach(i => i.selected = false);
      treeItem.selected = true;
      this.startShiftClickIdxTree = idx;
      this.currentTreePath = treeItem.path;
    }

    this.lastClickIdxTree = idx;
    this.totalSelectedTree = this.visibleTreeItems.filter(i => i.selected).length;
    this.selectedTreeItem = treeItem;


    if (this.totalSelectedTree === 1) {
      const allowedAsString: string = ModelTemplate.allowedChildrenForModel(this.config.models, this.selectedTreeItem.model).join(',');
      const canHavePages = allowedAsString.includes('page');
      if (this.expandOnSelection() && (this.settings.searchExpandTree || !canHavePages)) {
        if (treeItem.childrenLoaded) {
          this.refreshLayout(treeItem);
        } else {
          this.getTreeItems(treeItem, true, () => {
            this.refreshLayout(treeItem);
          });
        }
      }

      const path = this.treeItemPath(this.selectedTreeItem);
      if (!this.multiSelect()) {
        this.onSelectTreeItem.emit({ path, item: this.selectedTreeItem });
      }
      this.getTreeInfo(treeItem);
    } else {
      this.treeInfo.emit({ tree_info: {}, batchInfo: null });
    }

    if (this.multiSelect()) {
      this.onSelectTreeItem.emit({
        path: this.treeItemPath(treeItem),
        item: treeItem,
        event,
        selectedItems: this.visibleTreeItems.filter(item => item.selected),
        visibleItems: [...this.visibleTreeItems]
      });
    }
  }

  refreshLayout(treeItem: TreeDocumentItem) {
    if (!this.inSearch() && this.type() !== 'TreeWorkFlow') {
      const children = this.treeItems.filter(ti => ti.parentPid === treeItem.pid);
      if (children.length > 0) {
        this.layout.items.set(<DocumentItem[]>children);
        if (this.layout.selectedParentItem.pid !== treeItem.pid) {
          this.layout.selectedParentItem = <DocumentItem>treeItem;
        }
      }
    }
  }

  reloadTree(newPid: string) {
    // Kopirujeme objekt podrazeni ve stromu
    // this.selectItem(this.selectedItem);
    if (!this.selectedTreeItem) {
      return;
    }

    const parentPid = (this.selectedTreeItem as TreeDocumentItem).parentPid;
    if (!parentPid) {
      this.generateTree([this.selectedTreeItem.pid], this.selectedTreeItem);
      return;
    }

    const parentIndex = this.treeItems.findIndex(ti => ti.pid === parentPid);
    const parent = this.treeItems[parentIndex];
    if (!parent) {
      this.generateTree(this.initData().treePath, this.initData().rootTreeItem);
      return;
    }

    let deleteCount = 0;
    for (let i = parentIndex + 1; i < this.treeItems.length && this.treeItems[i].level > parent.level; i++) {
      deleteCount++;
    }

    this.treeItems.splice(parentIndex + 1, deleteCount);
    parent.childrenLoaded = false;
    this.getTreeItems(parent, true, () => {
      const newItemIndex = this.visibleTreeItems.findIndex(ti => ti.pid === newPid);
      if (newItemIndex > -1) {
        this.selectTreeItem(null, this.visibleTreeItems[newItemIndex] as TreeDocumentItem, newItemIndex);
      }
    });
  }

  expandTreeDeep() {
    this.expandTreeItemDeep(this.treeItems[0]);
  }

  expandTreeItemDeep(treeItem: TreeDocumentItem) {
    treeItem.expanded = true;
    if (!treeItem.childrenLoaded) {
      this.getTreeItems(treeItem, false, (children: TreeDocumentItem[]) => {
        // callback
        children.forEach(ch => {
          this.expandTreeItemDeep(ch);
        });
      });
    } else {
      this.treeItems.filter(ti => ti.parentPid === treeItem.pid).forEach(t => {
        this.expandTreeItemDeep(t);
      });
    }
  }

  expandTreeUntilSelected(treeItem: TreeDocumentItem | TreeWorkFlow, path: string[], idx: number) {
    treeItem.expanded = true;
    if (!treeItem.childrenLoaded) {
      this.getTreeItems(treeItem, false, (children: TreeDocumentItem[]) => {
        // callback
        if (path.length === 0) {
          //treeItem.selected = true;
          this.selectTreeItem(null, <TreeDocumentItem>treeItem, idx);
          // const lastParent = this.initData().treePath[this.initData().treePath.length - 1];
          // if (lastParent) {
          //   setTimeout(() => {
          //     document.getElementById(this.container() + '_' + lastParent).scrollIntoView({ block: 'center' });
          //   }, 550);
          // }
        } else {
          const childIdx = children.findIndex(ch => ch.pid === path[0]);
          if (childIdx >- 1) {
            this.expandTreeUntilSelected(children[childIdx], path.slice(1), childIdx);
          } else {
            this.selectTreeItem(null, <TreeDocumentItem>treeItem, idx);
          }
        }
      });
    }

  }



  sortTable(sortState: Sort) {
    this.sortField = sortState.active;
    this.sortAsc = sortState.direction === 'asc';
    const root = this.initData().rootTreeItem;
    this.treeItems = [];
    this.worflowTreeItems = [];
    if (this.type() === 'TreeWorkFlow') {
      this.worflowTreeItems = [root as TreeWorkFlow];
    } else {
      this.treeItems = [root as TreeDocumentItem];
    }
    this.getTreeItems(root, true);
    this.sortBy.emit(sortState);
  }

  

  rowColor(item: any): {color: string, bgcolor: string} {
    
    let ret = {color: '', bgcolor: ''};

    const cols: string[] =  (this.type() === 'TreeWorkFlow') ?
      this.settings.columnsWorkFlow.map(c => c.field)
      :
      this.settings.columnsSearchTree.map(c => c.field);

    cols.forEach(c => {
      const fc = this.cellColor('row', item, c);
      if (fc.color !== '' || fc.bgcolor !== '') {
        ret = fc;
      }
    })
    
    return ret
  }

  cellColor(scope: string, item: any, field: string): {color: string, bgcolor: string} {
    let ret = {color: '', bgcolor: ''};
    this.settings.colorsConfig.filter(cc => cc.field === field && cc.scope === scope).forEach(cc => {
      switch(cc.operator) {
        case 'exists': 
          ret = {color: cc.color, bgcolor: cc.bgcolor};
          break;
        case 'equals': 
          if (item[field]+'' === cc.value) {
            ret = {color: cc.color, bgcolor: cc.bgcolor};
          }
          break;
        case 'contains': 
          if (item[field]?.includes(cc.value)) {
            ret = {color: cc.color, bgcolor: cc.bgcolor};
          }
          break;
        case 'greater': 
          if (parseInt(item[field]) > parseInt(cc.value)) {
            ret = {color: cc.color, bgcolor: cc.bgcolor};
          }
          break;
        case 'smaller': 
          if (parseInt(item[field]) < parseInt(cc.value)) {
            ret = {color: cc.color, bgcolor: cc.bgcolor};
          }
          break;
        default:
      }
    })
    return ret
  }

}
