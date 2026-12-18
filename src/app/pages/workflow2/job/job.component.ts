import { MatTooltipModule } from '@angular/material/tooltip';
import { MatButtonModule } from '@angular/material/button';
import { NewMetadataDialogComponent } from '../../../dialogs/new-metadata-dialog/new-metadata-dialog.component';
import { CatalogDialogComponent } from '../../../dialogs/catalog-dialog/catalog-dialog.component';
import { WorkflowJobConversationComponent } from './workflow-job-conversation.component';
import { Component, DestroyRef, inject, signal, TemplateRef, ViewChild } from '@angular/core';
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
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { WfConfiguration } from '../wf-configuration';
import { AsyncPipe, DatePipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { ProtectedResourcePipe } from '../../../shared/protected-resource.pipe';
import { WorkflowJobLabelsComponent } from './workflow-job-labels.component';
import { WorkflowJobGroupComponent } from './workflow-job-group.component';
import { WorkflowJobMilestoneComponent } from './workflow-job-milestone.component';
import { WorkflowJobUserComponent } from './workflow-job-user.component';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { conversationId } from '../../../utils/conversation';
import { WorkflowConversationStateService } from '../../../services/workflow-conversation-state.service';
import { EMPTY, merge, of, Subject, timer } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';

@Component({
  selector: 'app-job',
  imports: [MatTooltipModule, MatButtonModule, FormsModule, MatDialogModule, RouterModule, TranslateModule, DatePipe, ProtectedResourcePipe, AsyncPipe,
    WorkflowJobConversationComponent, MatIconModule, MatProgressBarModule, MatFormFieldModule, MatInputModule, MatSelectModule, WorkflowJobLabelsComponent, WorkflowJobGroupComponent, WorkflowJobUserComponent, WorkflowJobMilestoneComponent],
  templateUrl: './job.component.html',
  styleUrl: './job.component.scss'
})
export class JobComponent {
  private destroyRef = inject(DestroyRef);
  targetConversationId: number | null = null;
  @ViewChild('conversationDialog', {static: true}) conversationDialog: TemplateRef<unknown>;
  private dialog = inject(MatDialog);
  private conversationDialogRef?: MatDialogRef<unknown>;

  readonly unreadConversationCount = signal(0);
  conversationSaving = false;
  private conversations = inject(WorkflowConversationStateService);
  private refreshConversationCount = new Subject<void>();

  metadataSaving = false;
  metadataDialogOpen = false;

  get canEditMetadata(): boolean {
    return !!this.physicalDocument && this.auth.user?.wfCreateJobFunction === true;
  }

  loading = signal<boolean>(false);
  job: WorkFlow;

  materials: WorkFlowMaterial[];
  hasObject: boolean;
  hasMetadata: boolean;
  physicalDocument: any;
  digitalObject: any;


  tasks: Task[];
  selectedTask: Task;
  currentTask: Task | undefined;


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
  ) {
    this.destroyRef.onDestroy(() => this.conversationDialogRef?.close());
  }

  ngOnInit(): void {
    merge(timer(0, 30000), this.refreshConversationCount).pipe(
      switchMap(() => this.job && this.auth.user
        ? this.conversations.unreadCount(this.job.id).pipe(catchError(() => EMPTY)) : of(0)),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(count => this.unreadConversationCount.set(count));
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.targetConversationId = conversationId(params.get('conversationId'));
      if (this.targetConversationId !== null) this.openConversation();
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
      this.refreshConversationCount.next();
      if (this.targetConversationId !== null) this.openConversation();
      this.getMaterial();
      this.getTasks();
      this.loading.set(false);
    });
  }

  openConversation(): void {
    if (!this.job || this.conversationDialogRef) return;
    const ref = this.dialog.open(this.conversationDialog, {
      width: '800px',
      maxWidth: '95vw',
      maxHeight: '90vh',
      ariaLabel: this.translator.instant('workflowConversation.title') + ': ' + this.job.label
    });
    this.conversationDialogRef = ref;
    ref.afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.conversationDialogRef = undefined;
      this.conversationSaving = false;
      this.refreshConversationCount.next();
    });
  }

  conversationLoaded(messageIds: number[]): void {
    if (!this.job || !this.auth.user || !messageIds.length) return;
    this.conversations.markLoadedRead(this.job.id, messageIds).pipe(
      catchError(() => of(undefined)),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(() => this.refreshConversationCount.next());
  }

  conversationSavingChanged(saving: boolean): void {
    this.conversationSaving = saving;
    if (this.conversationDialogRef) this.conversationDialogRef.disableClose = saving;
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

  editMetadata(editorType: 'metadata' | 'mods'): void {
    if (!this.canEditMetadata || this.metadataSaving || this.metadataDialogOpen) return;
    const material = this.physicalDocument;
    this.metadataDialogOpen = true;
    const ref = this.dialog.open(NewMetadataDialogComponent, {
      disableClose: true,
      height: '90%',
      width: '680px',
      panelClass: ['app-new-metadata-dialog', 'app-form-view-' + this.settings.appearance],
      data: {
        title: 'dialog.newMetadata.title_edit',
        isWorkFlow: true,
        isWorkFlowMaterial: true,
        jobId: this.job.id,
        model: this.job.model,
        timestamp: this.job.timestamp,
        content: material.metadata,
        selectedProfile: this.job.profileName,
        editorType
      }
    });
    ref.afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(result => {
      this.metadataDialogOpen = false;
      if (result?.mods && this.physicalDocument === material) {
        this.saveMetadata(material, result.mods);
      }
    });
  }

  loadMetadataFromCatalog(): void {
    if (!this.canEditMetadata || this.metadataSaving || this.metadataDialogOpen) return;
    const material = this.physicalDocument;
    this.metadataDialogOpen = true;
    const ref = this.dialog.open(CatalogDialogComponent, {
      data: {type: 'full'},
      width: '1200px',
      panelClass: ['app-dialog-catalog', 'app-form-view-' + this.settings.appearance]
    });
    ref.afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(result => {
      this.metadataDialogOpen = false;
      if (result?.mods && this.physicalDocument === material) {
        this.saveMetadata(material, result.mods);
      }
    });
  }

  private saveMetadata(material: any, metadata: string): void {
    this.metadataSaving = true;
    this.api.saveWorkflowMaterial({...material, metadata}).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        this.metadataSaving = false;
        if (response.response.errors) {
          this.ui.showErrorDialogFromObject(response.response.errors);
          return;
        }
        this.physicalDocument = response.response.data[0];
        this.getJob();
      },
      error: () => {
        this.metadataSaving = false;
        this.ui.showErrorSnackBar(this.translator.instant('workflow.materialSaveError'));
      }
    });
  }

  milestoneAssigned(saved: WorkFlow): void {
    // Assignment responses contain basic Job fields; preserve task/material projections.
    this.job = {...this.job, ...saved, milestoneId: saved.milestoneId ?? null};
  }

  groupAssigned(saved: Task): void {
    this.updateTaskAssignment(saved, 'assigneeGroupId');
  }

  userAssigned(saved: Task): void {
    this.updateTaskAssignment(saved, 'assigneeUserId');
  }

  private updateTaskAssignment(saved: Task, field: 'assigneeUserId' | 'assigneeGroupId'): void {
    const update = (task: Task | undefined) => task?.id === saved.id
      ? {...task, [field]: saved[field] ?? null, timestamp: saved.timestamp} : task;
    this.currentTask = update(this.currentTask);
    this.selectedTask = update(this.selectedTask);
    this.tasks = this.tasks?.map(task => update(task));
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
      const taskId = this.job.nextTaskRecordId;
      // Older job responses expose the task profile without the task record ID.
      // Resolve the same STARTED/READY ordering used by the API in that case.
      this.currentTask = taskId != null
        ? this.tasks.find(task => Number(task.id) === Number(taskId))
        : this.tasks.filter(task => task.state === 'STARTED' || task.state === 'READY')
          .sort((a, b) => Number(b.state === 'STARTED') - Number(a.state === 'STARTED')
            || (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER)
            || Number(a.id) - Number(b.id))[0];
      if (taskId != null && !this.currentTask) {
        this.api.getWorkflowTask(taskId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(result => {
          if (result.response.errors) {
            this.ui.showErrorDialogFromObject(result.response.errors);
            return;
          }
          this.currentTask = result.response.data[0];
        });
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
