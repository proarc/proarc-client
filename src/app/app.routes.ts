import { Routes } from '@angular/router';
import { LoginComponent } from './pages/login/login.component';
import { AuthGuard } from './shared/auth.guard';
import { TotestComponent } from './pages/totest/totest.component';
import { SettingsComponent } from './pages/settings/settings.component';
import { SearchComponent } from './pages/search/search.component';
import { RepositoryComponent } from './pages/repository/repository.component';
import { ConfirmLeaveEditorGuard } from './shared/confirm-leave-editor.guard';
import { ProcessManagementComponent } from './pages/process-management/process-management.component';
import { ImportComponent } from './pages/import/import.component';
import { BatchesComponent } from './pages/batches/batches.component';
import { AdminComponent } from './pages/admin/admin.component';
import { AdminGuard } from './shared/admin.guard';
import { EditUserComponent } from './pages/admin/edit-user/edit-user.component';
import { NewUserComponent } from './pages/admin/new-user/new-user.component';
import { DevicesComponent } from './pages/devices/devices.component';
import { DeviceComponent } from './pages/devices/device/device.component';
import { EditDeviceComponent } from './pages/devices/edit-device/edit-device.component';
import { EditAudioDeviceComponent } from './pages/devices/edit-audio-device/edit-audio-device.component';
import { WorkFlowComponent } from './pages/workflow/workflow.component';
import { TaskComponent } from './pages/workflow/task/task.component';
import { KrameriusComponent } from './pages/kramerius/kramerius.component';
import { SoftwareListComponent } from './pages/software/software-list.component';
import { SoftwareDetailComponent } from './pages/software/software-detail.component';
import { Workflow2Component } from './pages/workflow2/workflow2.component';
import { JobComponent } from './pages/workflow2/job/job.component';
import { TasksComponent } from './pages/workflow2/tasks/tasks.component';

export const routes: Routes = [
    { path: 'login', component: LoginComponent }, ,
    {
        path: '', canActivate: [AuthGuard], children: [
            { path: 'repository/:pid', component: RepositoryComponent, canDeactivate: [ConfirmLeaveEditorGuard] },
            { path: 'kramerius/:pid', component: KrameriusComponent },
            { path: 'settings', component: SettingsComponent },
            { path: 'chat', loadComponent: () => import('./pages/chat/chat.component').then(m => m.ChatComponent) },
            { path: 'notifications', loadComponent: () => import('./pages/notifications/notifications.component').then(m => m.NotificationsComponent) },
            { path: 'devices', component: DevicesComponent },
            { path: 'devices/new', component: EditDeviceComponent },
            { path: 'devices/:id', component: DeviceComponent },
            { path: 'devices/:id/edit', component: EditDeviceComponent },
            { path: 'devices/:device_id/audio/new', component: EditAudioDeviceComponent },
            { path: 'devices/:device_id/audio/:id/edit', component: EditAudioDeviceComponent },
            { path: 'software/:type/new', component: SoftwareDetailComponent },
            { path: 'software/:type/:id/edit', component: SoftwareDetailComponent },
            { path: 'software/:type/:id', component: SoftwareDetailComponent },
            { path: 'software/:type', component: SoftwareListComponent },
            { path: 'statistics', loadComponent: () => import('./pages/statistics/statistics.component').then(m => m.StatisticsComponent) },
            { path: 'search', component: SearchComponent },
            // { path: 'viewer', component: ViewerComponent },
            { path: 'process-management', component: ProcessManagementComponent },
            { path: 'process-management/edit/:batch_id', component: BatchesComponent, canDeactivate: [ConfirmLeaveEditorGuard] },
            { path: 'import', component: ImportComponent },
            { path: 'admin', component: AdminComponent, canActivate: [AdminGuard] },
            { path: 'admin/:id/edit-user', component: EditUserComponent },
            { path: 'admin/new-user', component: NewUserComponent },
            { path: 'workflow2', component: Workflow2Component },
            { path: 'workflow2/groups', loadComponent: () => import('./pages/workflow-groups/workflow-groups.component').then(m => m.WorkflowGroupsComponent) },
            { path: 'workflow2/labels', loadComponent: () => import('./pages/workflow-labels/workflow-labels.component').then(m => m.WorkflowLabelsComponent) },
            { path: 'workflow2/milestones', loadComponent: () => import('./pages/workflow-milestones/workflow-milestones.component').then(m => m.WorkflowMilestonesComponent) },
            { path: 'workflow2/milestones/:id', loadComponent: () => import('./pages/workflow-milestones/workflow-milestones.component').then(m => m.WorkflowMilestonesComponent) },
            { path: 'workflow2/tasks', component: TasksComponent },
            { path: 'workflow2/:id', component: JobComponent },

            { path: 'workflow',
                loadChildren: () =>
                    import('./app.routes-workflow')
                        .then(m => m.routesWorkflow)
                // children: [
                //     { path: '', component: WorkFlowComponent },
                //       { path: 'jobs', component: WorkFlowComponent },
                //       { path: 'jobs/:id', component: WorkFlowComponent },
                //       { path: 'tasks', component: TaskComponent },
                //       { path: 'my_tasks', component: TaskComponent },
                //       { path: 'task/:id', component: TaskComponent }
                //   ],
            },
            { path: 'totest', component: TotestComponent },
            { path: '', redirectTo: '/search', pathMatch: 'full' }
        ]
    }
];
