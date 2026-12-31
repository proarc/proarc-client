import { Component, signal } from '@angular/core';
import { Sort } from '@angular/material/sort';
import { WorkFlow, WorkFlowProfile } from '../../model/workflow.model';
import { LayoutService } from '../../services/layout-service';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { UIService } from '../../services/ui.service';
import { Configuration } from '../../shared/configuration';
import { UserSettings, UserSettingsService } from '../../shared/user-settings';
import { UserTableColoredComponent } from '../../components/user-table-colored/user-table-colored.component';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { WfConfiguration } from './wf-configuration';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { Utils } from '../../utils/utils';
import { FormsModule } from '@angular/forms';
import { NewObjectData, NewObjectDialogComponent } from '../../dialogs/new-object-dialog/new-object-dialog.component';
import { MatDialog } from '@angular/material/dialog';
import { NewMetadataDialogComponent } from '../../dialogs/new-metadata-dialog/new-metadata-dialog.component';
import { JobItem } from '../../model/job-item.model';

@Component({
  selector: 'app-workflow2',
  imports: [TranslateModule, UserTableColoredComponent, FormsModule,
    MatProgressBarModule, MatIconModule, MatButtonModule, MatSelectModule],
  templateUrl: './workflow2.component.html',
  styleUrl: './workflow2.component.scss'
})
export class Workflow2Component {

  loading = signal<boolean>(false);


  allJobs: JobItem[] = [];
  jobs: JobItem[] = [];
  selectedJob: JobItem;

  visibleSubJobs: any[] = [];

  workflowJobsSort: Sort = { active: 'created', direction: 'desc' };
  workflowJobsFilters: { [field: string]: string } = {};


  filterFields: { [field: string]: string } = {};

  views = signal<{name: string, filters: { [field: string]: string }}[]>([]);
  selectedView: {name: string, filters: { [field: string]: string }};
  
  actions = [
      {
        icon: 'launch',
        tooltip: 'workflow.open_job_detail',
        condition: (job: JobItem) => true,
        action: (job: JobItem) => this.jobClick({item: job})
      },
      {
        icon: 'library_add',
        tooltip: 'workflow.create_new_subjob',
        //color: 'var(--app-color-warn)',
        condition: (job: JobItem) => this.canAddSubJob(job),
        action: (job: JobItem) => this.createSubJob(job)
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
    private ui: UIService,
    public layout: LayoutService
  ) { }

  ngOnInit(): void {
    this.getWorkflowProfiles();
  }

  canAddSubJob(j: JobItem): boolean {
     const selectedProfile = this.wfconfig.profiles.find(p => p.name === j.profileName);
    return selectedProfile && this.auth.user.wfCreateJobFunction && selectedProfile.subjob && selectedProfile.subjob.length > 0;
  }
  

  getWorkflowProfiles() {

    this.wfconfig.getWorkflowProfiles(() => { 
      this.getWorkflow() 
    });
  }

  sortJobsTable(e: Sort) {
    this.workflowJobsSort = { active: e.active, direction: e.direction };
    this.getWorkflow();
  }

  openJob(item: JobItem) {
    this.router.navigate([item.id], { relativeTo: this.route })
  }

  jobClick(e: { item: JobItem, event?: MouseEvent, idx?: number }) {
    //this.selectedJob = e.item;
    this.router.navigate([e.item.id], { relativeTo: this.route })
  }

  filter(e: { field: string, value: string }) {
    this.workflowJobsFilters[e.field] = e.value;
    this.getWorkflow();
  }

  getWorkflow() {
    this.loading.set(true);
    this.jobs = [];
    let params = '?';
    params += '_sortBy=' + (this.workflowJobsSort.direction === 'desc' ? '-' : '') + this.workflowJobsSort.active;

    const keys: string[] = Object.keys(this.workflowJobsFilters);
    keys.forEach((k: string) => {
      if (this.workflowJobsFilters[k] !== '') {
        params += `&${k}=${this.workflowJobsFilters[k]}`;
      }
    });

    this.api.getWorkflow(params).subscribe((response: any) => {
      this.loading.set(false);
      if (response['response'].errors) {
        this.ui.showErrorDialogFromObject(response['response'].errors);
        return;
      }
      this.allJobs = response.response.data;
      this.jobs = this.allJobs.filter(j => !j.parentId);
      this.jobs.forEach(j => {
        j.level = 0;
        j.expandable = this.isExpandable(j);
      });
    });
  }

  isExpandable(job: JobItem) {

    const p = this.wfconfig.profiles.find(p => p.name === job.profileName);
    if (!p) {
      return false;
    }
    return p.subjob && p.subjob.length > 0;
  }

  selectView(e: { filters: {[field: string]: string}, sort: Sort}) {
    this.workflowJobsFilters = e.filters;
    this.workflowJobsSort = { active: e.sort.active, direction: e.sort.direction };
    this.getWorkflow();
  }

  createSubJob(job: JobItem) {
    const jobProfile = this.wfconfig.profiles.find(p => p.name === job.profileName);
    const profiles = this.wfconfig.profiles.filter(p => jobProfile.subjob.find(sj => sj.name === p.name));
    this.createJob(profiles, profiles[0], job.id)
  }

  createJob(profiles: WorkFlowProfile[], profile: WorkFlowProfile, parentId: number) {
    
      const models: string[] = profiles.map(p => p.name)
  
      const data: NewObjectData = {
        profiles: profiles,
        profile: profile,
        models: models,
        model: models[0],
        parentId: parentId,
        customPid: false,
        parentPid: null,
        fromNavbar: false,
        isJob: true
      }
      const dialogRef1 = this.dialog.open(NewObjectDialogComponent, {
        id: 'NewObjectDialogComponent',
        data: data,
        width: '680px',
        panelClass: ['app-dialog-new-object', 'app-form-view-' + this.settings.appearance]
      });
      dialogRef1.afterClosed().subscribe((result: any) => {
        if (result && result['data']) {
          this.api.getWorkflowMods(result.data.id, result.data.model).subscribe(mods => {
            const dialogRef = this.dialog.open(NewMetadataDialogComponent, {
              id: 'NewMetadataDialogComponent',
              disableClose: true,
              height: '90%',
              width: '680px',
              panelClass: ['app-new-metadata-dialog', 'app-form-view-' + this.settings.appearance],
              data: {
                isWorkFlow: true,
                jobId: result.data.id,
                model: result.data.model,
                timestamp: result.data.timestamp,
                content: mods.record.content,
                selectedProfile: result.data.profileName
              }
            });
            dialogRef.afterClosed().subscribe(res => {
              if (res?.item) {
                this.getWorkflow();
              }
            });
  
          });
        }
      });
    }


    getWorkFlowItems(e: {item: JobItem, callback: (items: any) => void}) {
      let params = '?parentId=' + e.item.id;
      // params += '&_sortBy=' + (this.sortAsc ? '' : '-') + this.sortField;

      e.item.children = [];
      e.item.loadingChildren = true;
  
      this.api.getWorkflow(params).subscribe((resp: any) => {
        if (resp['response'].errors) {
          this.ui.showErrorDialogFromObject(resp['response'].errors);
          return;
        }
  
        const children = resp.response.data;
        e.callback(children);
        
      });
    }

}
