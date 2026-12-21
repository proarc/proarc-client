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

@Component({
  selector: 'app-workflow2',
  imports: [TranslateModule, UserTableColoredComponent, FormsModule,
    MatProgressBarModule, MatIconModule, MatButtonModule, MatSelectModule],
  templateUrl: './workflow2.component.html',
  styleUrl: './workflow2.component.scss'
})
export class Workflow2Component {

  loading = signal<boolean>(false);


  allJobs: WorkFlow[] = [];
  jobs: WorkFlow[] = [];
  selectedJob: WorkFlow;

  visibleSubJobs: any[] = [];

  workflowJobsSort: Sort = { active: 'created', direction: 'desc' };
  workflowJobsFilters: { [field: string]: string } = {};


  filterFields: { [field: string]: string } = {};

  views = signal<{name: string, filters: { [field: string]: string }}[]>([]);
  selectedView: {name: string, filters: { [field: string]: string }};
  
  actions = [
      {
        icon: 'add',
        tooltip: 'workflow.create_new_subjob',
        //color: 'var(--app-color-warn)',
        condition: (job: WorkFlow) => this.canAddSubJob(job),
        action: (job: WorkFlow) => this.createSubJob(job)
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

  canAddSubJob(j: WorkFlow): boolean {
    //return true;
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

  openJob(item: WorkFlow) {
    this.router.navigate([item.id], { relativeTo: this.route })
  }

  jobClick(e: { item: WorkFlow, event?: MouseEvent, idx?: number }) {
    //this.selectedJob = e.item;
    this.router.navigate([e.item.id], { relativeTo: this.route })
  }

  filter(e: { field: string, value: string }) {
    this.workflowJobsFilters[e.field] = e.value;
    this.getWorkflow();
  }

  getWorkflow() {
    this.loading.set(true);
    // let id = this.route.snapshot.params['id'] ? parseInt(this.route.snapshot.params['id']) : null;
    // if (keepSelection) {
    //   id = this.selectedJob.id;
    // }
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

  isExpandable(job: WorkFlow) {

    const p = this.wfconfig.profiles.find(p => p.name === job.profileName);
    if (!p) {
      return false;
    }
    return p.subjob && p.subjob.length > 0;
  }

  selectSubJob(e: {path: string, item: any}) {

    // const job: WorkFlow = <WorkFlow>e.item;
    // this.selectedSubJob = job;
    // this.activeJob = job;
    
    // this.selectedSubJobProfile = this.profiles.find(p => p.name === job.profileName);
    // console.log(this.selectedSubJobProfile)
    // if (!job.childrenLoaded) {
    //   //this.getSubJobs(job);
    // }


    // this.getMaterial();
    // this.getTasks();

  }

  loadViews() {

  }

  selectView(e: { filters: {[field: string]: string}, sort: Sort}) {
    this.workflowJobsFilters = e.filters;
    this.workflowJobsSort = { active: e.sort.active, direction: e.sort.direction };
    this.getWorkflow();
  }

  createSubJob(job: WorkFlow) {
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

}
