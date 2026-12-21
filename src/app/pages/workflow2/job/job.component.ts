import { WorkflowJobConversationComponent } from './workflow-job-conversation.component';
import { Component, DestroyRef, inject, signal } from '@angular/core';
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
import { AsyncPipe, DatePipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { ProtectedResourcePipe } from '../../../shared/protected-resource.pipe';
import { WorkflowJobLabelsComponent } from './workflow-job-labels.component';
import { WorkflowJobGroupComponent } from './workflow-job-group.component';
import { WorkflowJobUserComponent } from './workflow-job-user.component';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { conversationId } from '../../../utils/conversation';
import { AngularSplitModule } from 'angular-split';

import {MatExpansionModule} from '@angular/material/expansion';
import { MaterialEditComponent } from '../../workflow/material-edit/material-edit.component';

@Component({
  selector: 'app-job',
  imports: [FormsModule, RouterModule, TranslateModule, DatePipe, ProtectedResourcePipe, AsyncPipe,
    AngularSplitModule, MatExpansionModule,
    WorkflowJobConversationComponent, MatIconModule, MatProgressBarModule,
    MatFormFieldModule, MatInputModule, MatSelectModule, WorkflowJobLabelsComponent,
    WorkflowJobGroupComponent, WorkflowJobUserComponent, MaterialEditComponent],
  templateUrl: './job.component.html',
  styleUrl: './job.component.scss'
})
export class JobComponent {
  private destroyRef = inject(DestroyRef);
  targetConversationId: number | null = null;

  loading = signal<boolean>(false);
  job: WorkFlow;

  readonly panelOpenState = signal(true);
  
  materials: WorkFlowMaterial[];
  hasObject: boolean;
  hasMetadata: boolean;
  physicalDocument: any;
  digitalObject: any;

  
  tasks: Task[];
  selectedTask: Task;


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
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.targetConversationId = conversationId(params.get('conversationId'));
    });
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
      this.physicalDocument = this.materials.find(m => m.type === 'PHYSICAL_DOCUMENT');
      this.hasMetadata = !!this.physicalDocument;
    });
  }

  groupAssigned(saved: WorkFlow): void {
    this.job.groupId = saved.groupId ?? null;
    this.job.timestamp = saved.timestamp;
  }

  userAssigned(saved: WorkFlow): void {
    this.job.ownerId = saved.ownerId;
    this.job.ownerName = saved.ownerName;
    this.job.timestamp = saved.timestamp;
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

      const t = this.tasks.find(t => t.profileName === this.job.nextTaskId);
      if (t) {
        this.selectTask(t);
      }
    });
  }

  selectTask(task: Task) {
    this.tasks.forEach(t => t.selected = false);
    task.selected = true;
    this.selectedTask = task;
    this.getParameters();
  }

  getParameters() {
    this.api.getWorkflowTaskParameters(this.selectedTask.id).subscribe((response: any) => {
      if (response['response'].errors) {
        this.ui.showErrorDialogFromObject(response['response'].errors);
        return;
      }
      this.selectedTask.parameters = response.response.data;
      // this.selectedtask.scanner = this.selectedtask.parameters.find((p: any) => p.valueMapId === 'wf.valuemap.scannerNow')?.value;
      // this.selectedtask.dpi = this.selectedtask.parameters.find((p: any) => p.valueMapId === 'wf.valuemap.dpi')?.value;

      // imageColor obcas vraci code a obcas value !!
      // const ic = this.parameters.find((p: any) => p.valueMapId === 'wf.valuemap.imageColor');
      // if (ic) {
      //   const icv = this.imageColors.find(c => c.value === ic.value || c.code === ic.value);
      //   if (icv) {
      //     this.imageColor = icv.value;
      //   }

      // }

    });
  }

  

  getParameterName(parameter: any): string {
    return parameter.paramRef || parameter.profileName || '';
  }

  getValueMapOptionValue(param: any, option: any): any {
    const valueField = param.optionValueField;
    return valueField && option[valueField] !== undefined ? option[valueField] : option.value;
  }

  getValueMapOptionDisplay(param: any, option: any): any {
    const displayField = param.optionDisplayField;
    return displayField && option[displayField] !== undefined ? option[displayField] : option.value;
  }

  getValueMap(field: string) {

    // imageColor obcas vraci code a obcas value !!
    // const ic = this.parameters.find((p: any) => p.valueMapId === 'wf.valuemap.imageColor');
    // if (ic) {
    //   this.imageColor = this.imageColors.find(c => c.value === ic.value || c.code === ic.value).code;
    // }


    return this.config.getValueMap(field);
  }

  thumb() {
    if (this.digitalObject?.pid) {
      return this.api.getStreamUrl(this.digitalObject.pid, 'THUMBNAIL');
    } else {
      return '';
    }
    
  }

}
