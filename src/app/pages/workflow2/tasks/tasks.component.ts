import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { UserTableColoredComponent } from '../../../components/user-table-colored/user-table-colored.component';
import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';
import { UIService } from '../../../services/ui.service';
import { Configuration } from '../../../shared/configuration';
import { UserSettings, UserSettingsService } from '../../../shared/user-settings';
import { WfConfiguration } from '../wf-configuration';
import { TaskItem } from '../../../model/task-item.model';
import { Sort } from '@angular/material/sort';

@Component({
  selector: 'app-tasks',
  imports: [TranslateModule, UserTableColoredComponent, FormsModule,
    MatProgressBarModule, MatIconModule, MatButtonModule, MatSelectModule],
  templateUrl: './tasks.component.html',
  styleUrl: './tasks.component.scss'
})
export class TasksComponent {
  loading = signal<boolean>(false);
  tasks: TaskItem[] = [];
  selectedTask: TaskItem;

  sort: Sort = { active: 'created', direction: 'desc' };
  filters: { [field: string]: string } = {};

  actions = [
    {
      icon: 'launch',
      tooltip: 'workflow.open_job_detail',
      condition: (item: TaskItem) => true,
      action: (item: TaskItem) => this.taskClick({ item: item })
    }
  ];

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private dialog: MatDialog,
    private translator: TranslateService,
    public auth: AuthService,
    private config: Configuration,
    public wfconfig: WfConfiguration,
    public settings: UserSettings,
    public settingsService: UserSettingsService,
    private api: ApiService,
    private ui: UIService
  ) { }

  ngOnInit(): void {
    this.wfconfig.getWorkflowProfiles(() => {
      this.getTasks()
    });
  }

  getTasks() {
    console.log('AAAAAAAAA')
    this.loading.set(true);
    this.tasks = [];
    let params = '?';
    if (this.sort.direction) {
      params += '_sortBy=' + (this.sort.direction === 'desc' ? '-' : '') + this.sort.active;
    }

    params += '&ownerId=' + this.auth.getUserId();

    const keys: string[] = Object.keys(this.filters);
    keys.forEach((k: string) => {
      if (this.filters[k] !== '') {
        params += `&${k}=${this.filters[k]}`;
      }
    });


    this.api.getWorkflowTasks(params).subscribe((response: any) => {

      this.loading.set(false);
      if (response['response'].errors) {
        this.ui.showErrorDialogFromObject(response['response'].errors);
        return;
      }
      this.tasks = response.response.data;

    });
  }


  sortTable(e: Sort) {
    this.sort = { active: e.active, direction: e.direction };
    this.getTasks();
  }

  openTask(item: TaskItem) {
    this.router.navigate([item.id], { relativeTo: this.route })
  }

  taskClick(e: { item: TaskItem, event?: MouseEvent, idx?: number }) {
    //this.selectedJob = e.item;
    this.router.navigate([e.item.id], { relativeTo: this.route })
  }

  filter(e: { field: string, value: string }) {
    this.filters[e.field] = e.value;
    this.getTasks();
  }

  selectView(e: { filters: { [field: string]: string }, sort: Sort }) {
    this.filters = e.filters;
    this.sort = { active: e.sort.active, direction: e.sort.direction };
    this.getTasks();
  }
}
