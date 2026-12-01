import { Component, signal } from '@angular/core';
import { Sort } from '@angular/material/sort';
import { WorkFlow } from '../../model/workflow.model';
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

@Component({
  selector: 'app-workflow2',
  imports: [TranslateModule, UserTableColoredComponent, MatProgressBarModule, MatIconModule],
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

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    //private dialog: MatDialog,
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

  getWorkflowProfiles() {

    this.wfconfig.getWorkflowProfiles(() => { 
      this.getWorkflow() 
    });
    // const profileNames = this.config.getValueMap('proarc.workflow.tasks');
    // const rUsers = this.api.getUsers();
    // const rProfiles = this.api.getWorkflowProfiles();
    // const rDevices = this.api.getDevices();
    // forkJoin([rUsers, rProfiles, rDevices]).subscribe(([users, profiles, devices]: [User[], any, Device[]]) => {
    //   this.wfconfig.users = users;

    //   if (profiles['response'].errors) {
    //     this.ui.showErrorDialogFromObject(profiles['response'].errors);
    //     return;
    //   }
    //   this.wfconfig.profiles = profiles.response.data;
    //   this.wfconfig.devices = devices;
    //   this.wfconfig.lists['model'] = this.config.models.map((p: string) => { return { code: p, value: this.translator.instant('model.' + p) } });
    //   this.wfconfig.lists['taskUser'] = this.wfconfig.users.map(p => { return { code: p.userId + '', value: p.name } });
    //   this.wfconfig.lists['state'] = this.wfconfig.states.map(p => { return { code: p.code, value: p.value } });
    //   this.wfconfig.lists['ownerId'] = this.wfconfig.users.map(p => { return { code: p.userId + '', value: p.name } });
    //   this.wfconfig.lists['priority'] = this.wfconfig.priorities.map(p => { return { code: p.code + '', value: p.value } });
    //   this.wfconfig.lists['profileName'] = [...this.wfconfig.profiles.map(p => { return { code: p.name + '', value: p.title } })
    //     , ...profileNames.map(p => { return { code: p.name + '', value: p.title } })
    //   ];

    //   //this.lists['profileName'] = profileNames.map(p => { return { code: p.name + '', value: p.title } });

    //   this.wfconfig.lists['deviceId'] = this.wfconfig.devices.map(p => { return { code: p.id + '', value: p.label } });
    //   this.wfconfig.lists['taskName'] = this.wfconfig.allTasks.map(p => { return { code: p.name + '', value: p.title } });
    //   this.getWorkflow(false);
    // });
  }

  sortJobsTable(e: Sort) {
    this.workflowJobsSort = { active: e.active, direction: e.direction };
    this.getWorkflow();
  }

  openJob(item: WorkFlow) {
    this.router.navigate([item.id], { relativeTo: this.route })
  }

  jobClick(e: { item: WorkFlow, event?: MouseEvent, idx?: number }) {
    this.selectedJob = e.item;
    //this.router.navigate([e.item.id], { relativeTo: this.route })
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
      // if (id) {
      //   const job = this.jobs.find(j => j.id === id);
      //   this.selectedJob = null;
      //   this.selectJob(job);
      // } else {
      //   this.selectJob(this.jobs[0]);
      // }
      this.loading.set(false);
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

}
