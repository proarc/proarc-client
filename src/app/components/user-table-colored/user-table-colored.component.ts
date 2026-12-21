import { CommonModule } from '@angular/common';
import { Component, effect, ElementRef, input, output, QueryList, signal, ViewChild, ViewChildren, ViewContainerRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSortModule, Sort, SortDirection } from '@angular/material/sort';
import { MatTable, MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { ResizecolDirective } from '../../resizecol.directive';
import { UIService } from '../../services/ui.service';
import { ColorConfig, Configuration, TableColumn, TableView } from '../../shared/configuration';
import { UserSettings, UserSettingsService } from '../../shared/user-settings';
import { Utils } from '../../utils/utils';
import { LayoutService } from '../../services/layout-service';


import { CdkDragDrop, CdkDropList, CdkDrag, moveItemInArray } from '@angular/cdk/drag-drop';
import { MatDialog } from '@angular/material/dialog';
import { ColumnsSettingsDialogComponent } from '../../dialogs/columns-settings-dialog/columns-settings-dialog.component';
import { TableItem } from '../../model/table-item.model';
import { RouterModule } from '@angular/router';
import { ColorsSettingsDialogComponent } from '../../dialogs/colors-settings-dialog/colors-settings-dialog.component';
import { trigger, state, style, transition, animate } from '@angular/animations';
import { TreeWorkFlow } from '../../model/workflow.model';
import { ApiService } from '../../services/api.service';
import {MatDividerModule} from '@angular/material/divider';

@Component({
  selector: 'app-user-table-colored',
  imports: [CommonModule, TranslateModule, FormsModule, RouterModule, MatMenuModule, 
    MatFormFieldModule, MatIconModule, MatButtonModule, MatProgressBarModule, 

    MatInputModule, MatSelectModule, MatTooltipModule, MatDividerModule,
    CdkDropList, CdkDrag, MatPaginatorModule,
    MatTableModule, MatSortModule, ResizecolDirective],
  templateUrl: './user-table-colored.component.html',
  styleUrl: './user-table-colored.component.scss',
  // -- table to expand --
  animations: [
    trigger('detailExpand', [
      state('collapsed', style({ height: '0px', minHeight: '0' })),
      state('expanded', style({ height: '*' })),
      transition('expanded <=> collapsed', animate('225ms cubic-bezier(0.4, 0.0, 0.2, 1)')),
    ]),
  ],
  // -- table to expand --
})
export class UserTableColoredComponent {

  @ViewChild('table', { static: true }) table: MatTable<TableItem>;
  @ViewChildren('matrow', { read: ViewContainerRef }) rows: QueryList<ViewContainerRef>;

  colsSettingsName = input<string>();
  withFilters = input<boolean>();
  initFilters = input<{ [field: string]: string }>({});
  withHeader = input<boolean>(true);
  actions = input<any[]>([]);
  items = input<any[]>();
  dateTimeZone = input<string | undefined>('+0000');
  sortField: string;
  sortDirection: SortDirection;

  sortBy = output<Sort>();
  selectItem = output<{ item: any, event: MouseEvent, idx: number }>();
  openItem = output<any>();
  getValidationError = output<string>();
  onFilter = output<{ field: string, value: string }>();
  onColumnLink = output<{ field: string, value: string }>();
  onFiltersChanged = output<{ filters: {[field: string]: string}, sort: Sort}>();

  draggable = input<boolean>();
  mousedown = output<any>();
  dragenter = output<{ e: any, idx: number }>();
  dragstart = output<{ item: TableItem, e: MouseEvent, idx: number }>();
  dragover = output<any>();
  dragend = output<any>();

  selectedColumns: TableColumn[];
  displayedColumns: string[];

  filterColumns: string[] = [];
  filterFields: { [field: string]: string } = {};

  prefixes: { [field: string]: string } = {};
  translatedValues = input<{ [field: string]: { [code: string]: string } }>({});
  //lists: { [field: string]: { code: string, value: string }[] } = {};
  lists = input<{ [field: string]: { code: string, value: string }[] }>({});
  statuses = [
    "undefined",
    "new",
    "assign",
    "connected",
    "processing",
    "described",
    "exported"]
  selectedState: string;

  progressMap = input<{[key: string]: string}>({});

  expandedElement: any[];
  

  views = signal<TableView[]>([]);
  view = input<string>('');
  selectedView: string;

  colorsConfig: ColorConfig[];

  constructor(
    private api: ApiService,
    private translator: TranslateService,
    private dialog: MatDialog,
    public settings: UserSettings,
    public settingsService: UserSettingsService,
    public config: Configuration,
    public ui: UIService,
    private layout: LayoutService) {
    effect(() => {
      this.scrollToLastClicked(this.layout.lastSelectedItem());
      const iv = this.view();
      if (iv) {
        this.loadViews();
        this.selectView(this.views().find(v => v.name === iv));
      }
    })
  }

  ngOnInit() {
    this.initColumns(this.colsSettingsName());
    this.loadViews();
  }

  initColumns(colsSettingsName: string) {
  this.selectedColumns = [];
  this.displayedColumns = [];
  this.filterColumns = [];
  this.filterFields = {};

  this.colorsConfig = Utils.clone(this.settings.colorsConfig);

    if (colsSettingsName === 'colsEditingRepo') {
      const models: string[] = [];
      this.items().forEach(i => {
        if (!models.includes(i.model)) {
          models.push(i.model);
        }
      });
      this.displayedColumns = [];
      if (this.settings.colsEditModeParent && this.layout.selectedParentItem?.model) {
        this.selectedColumns = this.settings.colsEditingRepo[this.layout.selectedParentItem.model].filter(c => c.selected && !this.selectedColumns.find(sc => sc.field === c.field));

      } else {
        this.selectedColumns = [];
        models.forEach(model => {
          const f = this.settings.colsEditingRepo[model].filter(c => c.selected && !this.selectedColumns.find(sc => sc.field === c.field));
          this.selectedColumns.push(...f);
        });
      }
    } else {
      const colsSettings: TableColumn[] = Utils.clone(this.settings[colsSettingsName]);
      this.selectedColumns = colsSettings.filter(c => c.selected);
    }
    
    this.selectedColumns.push({ field: 'actions', selected: true, width: 100, type: 'action' });
    this.displayedColumns = this.selectedColumns.map(c => c.field);
    this.selectedColumns.forEach(c => {
      // Older saved settings used a plain string column for resource types.
      if (c.field === 'typeOfResource') {
        c.type = 'translated';
      }
      if (c.type === 'list') {
        if (!this.lists()[c.field]) {
          this.lists()[c.field] = this.getList(c.field);
        }
      }
      this.prefixes[c.field] = this.prefixByType(c.field);

      if (this.withFilters()) {
        this.filterColumns.push(c.field + '-filter');
        this.filterFields[c.field] = this.initFilters()[c.field];
      }
    });
  }

  setColumns() {
    const model = this.layout.selectedParentItem ? this.layout.selectedParentItem.model : this.items()[0].model
    const dialogRef = this.dialog.open(ColumnsSettingsDialogComponent, {
      id: 'ColumnsSettingsDialogComponent',
      data: {
        colsSettingsName: this.colsSettingsName(),
        model: model,
      },
      width: '600px',
      panelClass: ['app-dialog-columns-settings', 'app-form-view-' + this.settings.appearance]
    });
    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        this.initColumns(this.colsSettingsName());
      }
    });
  }

  setColors() {
    const dialogRef = this.dialog.open(ColorsSettingsDialogComponent, {
      id: 'ColorsSettingsDialogComponent',
      //width: '900px',
      panelClass: ['app-form-view-' + this.settings.appearance]
    });
    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        this.colorsConfig = Utils.clone(this.settings.colorsConfig);
        this.table.renderRows();
      }
    });
    
  }

  scrollToLastClicked(item: TableItem) {
    // const index = this.layout.lastItemIdxClicked;
    // if (index < 0) {
    //   return;
    // }
    if (!this.rows) {
      return;
    }
    if (!item) {
      return
    }
    let row = this.rows.find(tr => tr.element.nativeElement.id === 'tr_' + item.pid);
    if (row) {
      setTimeout(() => {
        row.element.nativeElement.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }, 100);
    }
  }

  listValue(field: string, code: string) {
    if (!this.lists()[field]) {
      return code;
    }
    const el = this.lists()[field].find(el => el.code === code + '');
    return el ? el.value : code;
  }

  translatedValue(field: string, code: string | string[]): string {
    if (Array.isArray(code)) {
      return code.map(value => this.translatedValue(field, value)).join(', ');
    }
    const value = this.translatedValues()[field]?.[code];
    if (value) {
      return value;
    }

    const key = this.prefixes[field] + code;
    const translated = this.translator.instant(key);
    return translated === key ? code : translated;
  }

  getList(f: string): { code: string, value: string }[] {
    switch (f) {
      case 'status': return this.statuses.map((p: string) => { return { code: p, value: this.translator.instant('editor.atm.statuses.' + p) } });
      case 'model': return this.config.models.map((p: string) => { return { code: p, value: this.translator.instant('model.' + p) } });
      // case 'taskUser': return this.config.models.map((p: string) => { return { code: p, value: this.translator.instant('model.' + p) } });
      // case 'ownerId': return this.config.models.map((p: string) => { return { code: p, value: this.translator.instant('model.' + p) } });
      // case 'state': return this.config.models.map((p: string) => { return { code: p, value: this.translator.instant('model.' + p) } });
      default: return this.lists()[f];
    }
  }

  saveColumnsSizes(e: any, field?: string) {
    if (this.colsSettingsName() === 'colsEditingRepo') {
      const model = this.settings.colsEditModeParent ? this.layout.selectedParentItem?.model : this.items()[0].model;
      const el = this.settings.colsEditingRepo[model].find((c: any) => c.field === field);
      if (el) {
        el.width = e;
      }

    } else {
      const el = this.settings[this.colsSettingsName()].find((c: any) => c.field === field);
      if (el) {
        el.width = e;
      } else {
        console.log("nemelo by")
      }
    }
    this.settingsService.save();
    this.selectedColumns.find((c: any) => c.field === field).width = e;
  }

  prefixByType(f: string): string {
    switch (f) {
      case 'status': return 'editor.atm.statuses.';
      case 'model': return 'model.';
      case 'typeOfResource': return 'mods.option.';
      case 'priority': return 'formField.priorities.';
      case 'profile': return 'formField.profiles.';
      case 'pageType': return 'pageType.';
      case 'pagePosition': return 'editor.pages.page_position_';
      default: return '';
    }
  }

  sortTable(sortState: Sort) {
    this.sortField = sortState.active;
    this.sortDirection = sortState.direction;
    this.sortBy.emit(sortState);
  }

  onSelectItem(item: TableItem, event: MouseEvent, idx: number) {
    if (event.detail === 2) {
      // stop on dblclick
      return;
    }
    this.expandItem(item)
    // this.selectItem.emit({ item, event, idx })
  }

  onOpenItem(item: TableItem, event: MouseEvent) {
    this.openItem.emit(item);
  }

  onGetValidationError(id: string) {
    this.getValidationError.emit(id)
  }

  drop(event: CdkDragDrop<string>) {
    const items = this.items();
    const previousIndex = items.findIndex(d => d === event.item.data);
    if (previousIndex < 0 || previousIndex === event.currentIndex || !event.isPointerOverContainer) {
      return;
    }

    const selected = items.filter(item => item.selected);
    if (event.item.data.selected && selected.length > 1) {
      // Insert before the target when moving up, and after it when moving down.
      const boundary = event.currentIndex + (previousIndex < event.currentIndex ? 1 : 0);
      const insertionIndex = items.slice(0, boundary).filter(item => !item.selected).length;
      const remaining = items.filter(item => !item.selected);
      remaining.splice(insertionIndex, 0, ...selected);
      items.splice(0, items.length, ...remaining);
    } else {
      moveItemInArray(items, previousIndex, event.currentIndex);
    }
    this.table.renderRows();
    this.dragend.emit(items);
  }

  // dropCol(event: CdkDragDrop<any>) {
  //   const previousIndex = this.displayedColumns.findIndex(d => d === event.item.data);

  //   moveItemInArray(this.displayedColumns, previousIndex, event.currentIndex);
  //   this.table.renderRows();
  // }

  filter(field: string, value: string) {
    // if (this.filterFields[field]) {
    //   this.filterFields[field] = value;
    // } else {
    //   this.filterFields.push({ field, value });
    // }
    this.filterFields[field] = value;
    // if (field === 'state') {
    //   this.selectedState = value;
    // }
    this.onFilter.emit({ field, value });
  }

  columnLink(field: string, value: string) {
    this.onColumnLink.emit({ field, value });
  }

  rowColor(item: any): {color: string, bgcolor: string} {
    
    let ret = {color: '', bgcolor: ''};
    const cols: string[] = this.settings[this.colsSettingsName()].map((c:any) => c.field);

    this.colorsConfig.filter(cc => cc.scope === 'row').forEach(cc => {
      cols.forEach(c => {
        //const fc = this.cellColor('row', item, c);
        const fc = this.getColor(item, c, cc);
        if (fc.color !== '') {
          ret.color = fc.color;
        }
        if (fc.bgcolor !== '') {
          ret.bgcolor = fc.bgcolor;
        }
      })
    });
    
    return ret
  }

  cellColor(scope: string, item: any, field: string): {color: string, bgcolor: string} {
    let ret = {color: '', bgcolor: ''};
    this.colorsConfig.filter(cc => cc.field === field && cc.scope === scope).forEach(cc => {
      const c = this.getColor(item, field, cc);
      if (c.color) {
        ret.color = c.color;
      }
      if (c.bgcolor) {
        ret.bgcolor = c.bgcolor;
      }
      //ret = this.getColor(item, field, cc);
    })
    return ret
  }

  getColor(item: any, field: string, cc: { field: string, color: string, bgcolor: string, operator: string, scope: string, value: string }) {
    let ret = {color: '', bgcolor: ''};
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
    return ret
  }

  expandItem(item: any) {
    // this.items().forEach((i: any) => {i.expanded = false})
    item.expanded = !item.expanded;
    this.expandedElement = this.expandedElement === item ? null : item;
    
    if (!item.childrenLoaded)
    this.getWorkFlowItems(item);
      
  }

  getWorkFlowItems(treeItem: TreeWorkFlow) {
      let params = '?parentId=' + treeItem.id;
      // params += '&_sortBy=' + (this.sortAsc ? '' : '-') + this.sortField;

      treeItem.children = [];
      treeItem.loadingChildren = true;
  
      this.api.getWorkflow(params).subscribe((resp: any) => {
        if (resp['response'].errors) {
          this.ui.showErrorDialogFromObject(resp['response'].errors);
          return;
        }
        
        treeItem.childrenLoaded = true;
        treeItem.loadingChildren = false;
  
        const children = resp.response.data;
        treeItem.anyChild = children.length > 0;
        const treeChildren: TreeWorkFlow[] = children.map((c: any) => {
          const ti: TreeWorkFlow = <TreeWorkFlow>c;
          ti.level = treeItem.level + 1;
          ti.expandable = true;
          ti.parentId = treeItem.id;
          ti.path = treeItem.path ? (treeItem.path + '/' + c.pid) : (treeItem.pid + '/' + c.pid);
          return ti;
        });
  
        treeItem.children = children;
       
      });
    }


  loadViews() {
    this.views.set([...this.settings.workflowViews]);
  }

  saveView() {
    const name = prompt('Nazev pohledu', this.selectedView ? this.selectedView : '');
    if (!name) {
      return;
    }

    const v = this.views().find(v => v.name === name);

    if (v) {
      const overwrite = confirm('Pohled s takovym nazvem existuje. Chcete presat?');
      if (overwrite) {
        v.filters = Utils.clone(this.filterFields);
        v.cols = Utils.clone(this.selectedColumns);
        v.colors = Utils.clone(this.colorsConfig);
        v.sort = {active: this.sortField, direction: this.sortDirection};
      } else {
        return;
      }
    } else {
      this.views().push({
        name: name,
        filters: Utils.clone(this.filterFields),
        cols: Utils.clone(this.selectedColumns),
        colors: Utils.clone(this.colorsConfig),
        sort: {active: this.sortField, direction: this.sortDirection}
      });
    }
    this.saveViews();
  }

  saveViews() {
    this.settings.workflowViews = [...this.views()];
    this.settingsService.save();
  }

  selectView(view: TableView) {
  //selectView(e: any) {
    this.selectedView = view.name;
    this.filterFields = view.filters;
    if (view.colors) {
      this.colorsConfig = Utils.clone(view.colors);
    }
      

    if (view.cols) {
      this.selectedColumns = Utils.clone(view.cols);
      this.displayedColumns = [];
      this.filterColumns = [];
      this.displayedColumns = this.selectedColumns.map(c => c.field);
      view.cols.forEach(c => {
        if (c.field === 'typeOfResource') {
          c.type = 'translated';
        }
        if (c.type === 'list') {
          if (!this.lists()[c.field]) {
            this.lists()[c.field] = this.getList(c.field);
          }
        }
        this.prefixes[c.field] = this.prefixByType(c.field);

        if (this.withFilters()) {
          this.filterColumns.push(c.field + '-filter');
        }
      });
    }
    
    if (view.sort) {
      this.sortField = view.sort.active;
      this.sortDirection = view.sort.direction;
    }
    this.onFiltersChanged.emit({filters: view.filters, sort: view.sort});
  }

  
  @ViewChild('importViewsInput') importViewsInput: ElementRef;
  importViews() {
    this.importViewsInput.nativeElement.value = '';
    this.importViewsInput.nativeElement.click();
  }

  uploadFile(event: any) {
    const files = <Array<File>>event.target.files;
    if (files.length !== 1) {
      return;
    }
    const file = files[0];

    if (file) {
      // Read the file
      const reader = new FileReader();
      reader.onload = () => {
        const s: any = reader.result;
        this.views.set(JSON.parse(s));
        this.saveViews();
      };
      reader.onerror = () => {
        alert("Error reading the file. Please try again.");
      };
      reader.readAsText(file);
    }
  }

  exportViews() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(this.views())], { type: 'text/json;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'proarc_workflow_views.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
