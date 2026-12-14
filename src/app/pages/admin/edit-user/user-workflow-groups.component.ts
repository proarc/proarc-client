import { Component, Input, OnChanges, OnDestroy } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { MatSortModule, Sort } from '@angular/material/sort';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { WorkflowGroup } from '../../../model/workflow-group.model';
import { ApiService } from '../../../services/api.service';

@Component({
  selector: 'app-user-workflow-groups',
  imports: [TranslateModule, MatButtonModule, MatProgressBarModule, MatTableModule, MatSortModule],
  templateUrl: './user-workflow-groups.component.html',
  styles: [`
    :host { display: block; font: inherit; }
    table { width: 100%; table-layout: fixed; font: inherit; }
    td { font: inherit; white-space: pre-wrap; overflow-wrap: anywhere; }
    th { font-family: inherit; font-weight: 400; letter-spacing: normal; }
    th, td { padding-left: 0; padding-right: 16px; }
    .mat-column-label { width: 40%; }
    .empty { margin: 0; padding: 8px 0; }
  `]
})
export class UserWorkflowGroupsComponent implements OnChanges, OnDestroy {
  @Input({required: true}) userId!: number;
  groups: WorkflowGroup[] = [];
  sortedGroups: WorkflowGroup[] = [];
  sort: Sort = {active: '', direction: ''};
  columns = ['label', 'hint'];
  loading = false;
  failed = false;
  private request?: Subscription;

  constructor(private api: ApiService, private translator: TranslateService) {}

  sortGroups(sort: Sort): void {
    this.sort = sort;
    const field = sort.active;
    if (!sort.direction || (field !== 'label' && field !== 'hint')) {
      this.sortedGroups = this.groups;
      return;
    }
    const direction = sort.direction === 'asc' ? 1 : -1;
    this.sortedGroups = [...this.groups].sort((a, b) => direction *
      (a[field] || '').localeCompare(b[field] || '', this.translator.currentLang || 'cs',
        {numeric: true, sensitivity: 'base'}));
  }

  ngOnChanges(): void { this.load(); }
  ngOnDestroy(): void { this.request?.unsubscribe(); }

  load(): void {
    this.request?.unsubscribe();
    this.groups = [];
    this.sortedGroups = [];
    this.failed = false;
    this.loading = true;
    this.request = this.api.getUserWorkflowGroups(this.userId).subscribe({
      next: groups => {
        this.groups = groups;
        this.sortGroups(this.sort);
        this.loading = false;
      },
      error: () => { this.loading = false; this.failed = true; }
    });
  }
}
