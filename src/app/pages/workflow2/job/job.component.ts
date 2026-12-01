import { Component, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';
import { LayoutService } from '../../../services/layout-service';
import { UIService } from '../../../services/ui.service';
import { Configuration } from '../../../shared/configuration';
import { UserSettings, UserSettingsService } from '../../../shared/user-settings';
import { WorkFlow, WorkFlowMaterial, Task } from '../../../model/workflow.model';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { FormsModule } from '@angular/forms';
import { WfConfiguration } from '../wf-configuration';
import { DatePipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-job',
  imports: [FormsModule, RouterModule, TranslateModule, MatIconModule, MatProgressBarModule, DatePipe],
  templateUrl: './job.component.html',
  styleUrl: './job.component.scss'
})
export class JobComponent {

  loading = signal<boolean>(false);
  job: WorkFlow;
  
  materials: WorkFlowMaterial[];
  hasObject: boolean;
  hasMetadata: boolean;
  physicalDocument: any;
  digitalObject: any;

  
  tasks: Task[];
  selectedtask: Task;


  constructor(
    private route: ActivatedRoute,
    private router: Router,
    public wfconfig: WfConfiguration,
    private translator: TranslateService,
    public auth: AuthService,
    public config: Configuration,
    public settings: UserSettings,
    public settingsService: UserSettingsService,
    private api: ApiService,
    private ui: UIService,
    public layout: LayoutService
  ) { }

  ngOnInit(): void {
    if (this.wfconfig.inited) {
      this.getJob();
    } else {
      this.wfconfig.getWorkflowProfiles(() => {this.getJob()});
    }
  }

  getJob() {
    this.loading.set(true);
    let id = this.route.snapshot.params['id'] ? parseInt(this.route.snapshot.params['id']) : null;
    let params = '?';
    params += 'id=' + id;

    this.api.getWorkflow(params).subscribe((response: any) => {
      if (response['response'].errors) {
        this.ui.showErrorDialogFromObject(response['response'].errors);
        return;
      }
      this.job = response.response.data[0];
      this.getMaterial();
      this.getTasks();
      this.loading.set(false);
    });
  }

  getMaterial() {
    this.api.getWorkflowMaterial(this.job.id).subscribe((response: any) => {
      if (response['response'].errors) {
        this.ui.showErrorDialogFromObject(response['response'].errors);
        return;
      }
      this.materials = response.response.data;
      this.hasObject = !!this.materials.find(m => m.type === 'DIGITAL_OBJECT')?.pid;
      this.digitalObject = this.materials.find(m => m.type === 'DIGITAL_OBJECT');
      this.physicalDocument = this.materials.find(m => m.type === 'PHYSICAL_DOCUMENT');
      this.hasMetadata = !!this.physicalDocument;
    });
  }

  getTasks() {
    let params = '?jobId=' + this.job.id;
    // if (this.tasksSortDir) {
    //   params += '&_sortBy=' + (this.tasksSortDir === 'desc' ? '-' : '') + this.tasksSortField;
    // }

    this.api.getWorkflowTasks(params).subscribe((response: any) => {
      if (response['response'].errors) {
        this.ui.showErrorDialogFromObject(response['response'].errors);
        return;
      }
      this.tasks = response.response.data;
    });
  }

  selectTask(task: Task) {
    this.tasks.forEach(t => t.selected = false);
    task.selected = true;
    this.selectedtask = task;
  }

}
