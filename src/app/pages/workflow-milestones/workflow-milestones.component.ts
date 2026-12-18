import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { SimpleDialogComponent } from '../../dialogs/simple-dialog/simple-dialog.component';
import { SimpleDialogData } from '../../dialogs/simple-dialog/simple-dialog';
import { WorkflowMilestone } from '../../model/workflow-milestone.model';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { UIService } from '../../services/ui.service';
import { UserSettings } from '../../shared/user-settings';
import { EditWorkflowMilestoneDialogComponent } from './edit-workflow-milestone-dialog.component';
import { WorkflowMilestoneDetailComponent } from './workflow-milestone-detail.component';

@Component({
  selector: 'app-workflow-milestones',
  imports: [RouterModule, TranslateModule, MatButtonModule, MatIconModule,
    MatProgressBarModule, MatTableModule, MatSortModule, WorkflowMilestoneDetailComponent],
  templateUrl: './workflow-milestones.component.html',
  styleUrl: './workflow-milestones.component.scss'
})
export class WorkflowMilestonesComponent implements OnInit {
  private destroyRef = inject(DestroyRef);
  items: WorkflowMilestone[] = [];
  columns = ['label', 'hint', 'dueDate'];
  selectedItem: WorkflowMilestone | null = null;
  sort: Sort = {active: '', direction: ''};
  sortedItems: WorkflowMilestone[] = [];
  loading = false;
  deleting = false;
  error = '';
  panelSaving = false;
  private requestedId: number | null = null;
  private itemsLoaded = false;

  constructor(private api: ApiService, public auth: AuthService,
    private dialog: MatDialog, private translator: TranslateService,
    private ui: UIService, private settings: UserSettings, private route: ActivatedRoute) {}

  get blocked(): boolean { return this.loading || this.deleting || this.panelSaving; }

  get canManage(): boolean {
    return this.auth.user?.wfCreateJobFunction === true;
  }

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const id = params.get('id');
      this.requestedId = id === null ? null : Number(id);
      if (this.itemsLoaded) this.resolveSelection();
    });
    this.load();
  }

  select(item: WorkflowMilestone): void {
    if (this.blocked || this.selectedItem?.id === item.id) return;
    this.requestedId = item.id;
    this.selectedItem = item;
  }

  private resolveSelection(): void {
    const id = this.requestedId ?? this.selectedItem?.id;
    this.selectedItem = this.items.find(item => item.id === id) || null;
    if (id != null && !this.selectedItem) this.error = this.translator.instant('workflowMilestones.notFound');
  }

  load(): void {
    if (this.blocked) return;
    this.loading = true;
    this.error = '';
    this.api.getWorkflowMilestones().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: items => {
        this.items = items;
        this.itemsLoaded = true;
        this.resolveSelection();
        this.sortItems(this.sort);
        this.loading = false;
      },
      error: error => {
        this.loading = false;
        this.error = error?.message || this.translator.instant('workflowMilestones.loadFailed');
      }
    });
  }

  sortItems(sort: Sort): void {
    this.sort = sort;
    const field = sort.active;
    if (!sort.direction || (field !== 'label' && field !== 'hint' && field !== 'dueDate')) {
      this.sortedItems = this.items;
      return;
    }
    const direction = sort.direction === 'asc' ? 1 : -1;
    this.sortedItems = [...this.items].sort((a, b) => direction *
      (a[field] || '').localeCompare(b[field] || '', this.translator.currentLang || 'cs',
        {numeric: true, sensitivity: 'base'}));
  }

  edit(item?: WorkflowMilestone): void {
    if (!this.canManage || this.blocked) return;
    this.dialog.open(EditWorkflowMilestoneDialogComponent, {
      data: item ? {...item} : null,
      width: '560px', maxWidth: '95vw',
      panelClass: ['app-form-view-' + this.settings.appearance]
    }).afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(saved => {
      if (saved) {
        this.ui.showInfoSnackBar(this.translator.instant('workflowMilestones.saved'));
        this.load();
      }
    });
  }

  remove(item: WorkflowMilestone): void {
    if (!this.canManage || this.blocked) return;
    this.deleting = true;
    const data: SimpleDialogData = {
      title: this.translator.instant('workflowMilestones.deleteTitle'),
      message: this.translator.instant('workflowMilestones.deleteMessage', {label: item.label}),
      btn1: {label: this.translator.instant('common.yes'), value: 'yes', color: 'warn'},
      btn2: {label: this.translator.instant('common.no'), value: 'no', color: 'default'}
    };
    this.dialog.open(SimpleDialogComponent, {
      data, panelClass: ['app-dialog-simple', 'app-form-view-' + this.settings.appearance]
    }).afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(result => {
      if (result !== 'yes') { this.deleting = false; return; }
      this.api.deleteWorkflowMilestone(item.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.deleting = false;
          if (this.selectedItem?.id === item.id) {
            this.selectedItem = null;
            this.requestedId = null;
          }
          this.ui.showInfoSnackBar(this.translator.instant('workflowMilestones.deleted'));
          this.load();
        },
        error: error => {
          this.deleting = false;
          this.ui.showErrorDialogFromString(error?.message || this.translator.instant('workflowMilestones.deleteFailed'));
        }
      });
    });
  }
}
