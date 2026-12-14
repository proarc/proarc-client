import { WorkflowGroupMembersComponent } from './workflow-group-members.component';
import { Component, OnInit } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { RouterModule } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { SimpleDialogComponent } from '../../dialogs/simple-dialog/simple-dialog.component';
import { SimpleDialogData } from '../../dialogs/simple-dialog/simple-dialog';
import { WorkflowGroup } from '../../model/workflow-group.model';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { UIService } from '../../services/ui.service';
import { UserSettings } from '../../shared/user-settings';
import { EditWorkflowGroupDialogComponent } from './edit-workflow-group-dialog.component';

@Component({
  selector: 'app-workflow-groups',
  imports: [RouterModule, TranslateModule, MatButtonModule, MatIconModule,
    MatProgressBarModule, MatTableModule, MatSortModule, WorkflowGroupMembersComponent],
  templateUrl: './workflow-groups.component.html',
  styleUrl: './workflow-groups.component.scss'
})
export class WorkflowGroupsComponent implements OnInit {
  items: WorkflowGroup[] = [];
  columns = ['label', 'hint'];
  selectedItem: WorkflowGroup | null = null;
  sort: Sort = {active: '', direction: ''};
  sortedItems: WorkflowGroup[] = [];
  loading = false;
  deleting = false;
  error = '';

  constructor(private api: ApiService, public auth: AuthService,
    private dialog: MatDialog, private translator: TranslateService,
    private ui: UIService, private settings: UserSettings) {}

  get canManage(): boolean {
    return this.auth.user?.wfCreateJobFunction === true;
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    if (this.loading || this.deleting) return;
    this.loading = true;
    this.error = '';
    this.api.getWorkflowGroups().subscribe({
      next: items => {
        this.items = items;
        this.selectedItem = items.find(item => item.id === this.selectedItem?.id) || null;
        this.sortItems(this.sort);
        this.loading = false;
      },
      error: error => {
        this.loading = false;
        this.error = error?.message || this.translator.instant('workflowGroups.loadFailed');
      }
    });
  }

  sortItems(sort: Sort): void {
    this.sort = sort;
    const field = sort.active;
    if (!sort.direction || (field !== 'label' && field !== 'hint' && field !== 'note')) {
      this.sortedItems = this.items;
      return;
    }
    const direction = sort.direction === 'asc' ? 1 : -1;
    this.sortedItems = [...this.items].sort((a, b) => direction *
      (a[field] || '').localeCompare(b[field] || '', this.translator.currentLang || 'cs',
        {numeric: true, sensitivity: 'base'}));
  }

  edit(item?: WorkflowGroup): void {
    if (!this.canManage || this.loading || this.deleting) return;
    this.dialog.open(EditWorkflowGroupDialogComponent, {
      data: item ? {...item} : null,
      width: '560px', maxWidth: '95vw',
      panelClass: ['app-form-view-' + this.settings.appearance]
    }).afterClosed().subscribe(saved => {
      if (saved) {
        this.ui.showInfoSnackBar(this.translator.instant('workflowGroups.saved'));
        this.load();
      }
    });
  }

  remove(item: WorkflowGroup): void {
    if (!this.canManage || this.loading || this.deleting) return;
    this.deleting = true;
    const data: SimpleDialogData = {
      title: this.translator.instant('workflowGroups.deleteTitle'),
      message: this.translator.instant('workflowGroups.deleteMessage', {label: item.label}),
      btn1: {label: this.translator.instant('common.yes'), value: 'yes', color: 'warn'},
      btn2: {label: this.translator.instant('common.no'), value: 'no', color: 'default'}
    };
    this.dialog.open(SimpleDialogComponent, {
      data, panelClass: ['app-dialog-simple', 'app-form-view-' + this.settings.appearance]
    }).afterClosed().subscribe(result => {
      if (result !== 'yes') { this.deleting = false; return; }
      this.api.deleteWorkflowGroup(item.id).subscribe({
        next: () => {
          this.deleting = false;
          this.ui.showInfoSnackBar(this.translator.instant('workflowGroups.deleted'));
          this.load();
        },
        error: error => {
          this.deleting = false;
          this.ui.showErrorDialogFromString(error?.message || this.translator.instant('workflowGroups.deleteFailed'));
        }
      });
    });
  }
}
