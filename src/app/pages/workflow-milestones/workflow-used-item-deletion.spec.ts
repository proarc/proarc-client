import { HttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { Observable, of, throwError } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { UIService } from '../../services/ui.service';
import { Configuration } from '../../shared/configuration';
import { UserSettings } from '../../shared/user-settings';
import { WorkflowLabelsComponent } from '../workflow-labels/workflow-labels.component';
import { WorkflowGroupsComponent } from '../workflow-groups/workflow-groups.component';
import { WorkflowMilestonesComponent } from './workflow-milestones.component';

describe('Deletion of used workflow items', () => {
  const cases = [
    {name: 'label', component: WorkflowLabelsComponent, get: 'getWorkflowLabels', remove: 'deleteWorkflowLabel'},
    {name: 'group', component: WorkflowGroupsComponent, get: 'getWorkflowGroups', remove: 'deleteWorkflowGroup'},
    {name: 'milestone', component: WorkflowMilestonesComponent, get: 'getWorkflowMilestones', remove: 'deleteWorkflowMilestone'}
  ] as const;
  for (const item of cases) {
    it('treats an HTTP 200 application error as a rejected ' + item.name + ' deletion', () => {
      const http = jasmine.createSpyObj<HttpClient>('HttpClient', ['delete']);
      http.delete.and.returnValue(of({response: {status: -1, errorMessage: 'Item is used by a workflow job.'}}));
      const api = new ApiService(http, {proarcUrl: '/api'} as Configuration);
      const request: Observable<unknown> = api[item.remove](7);
      request.subscribe({next: () => fail('Unexpected success'), error: error => expect(error.message).toBe('Item is used by a workflow job.')});
    });
    it('preserves selection, rows and retry controls after rejected ' + item.name + ' deletion', async () => {
      const value = {id: 7, timestamp: 1, label: 'Used item'};
      const api: any = jasmine.createSpyObj('ApiService', [item.get, item.remove, 'getWorkflowGroupMembers', 'getUsers']);
      api[item.get].and.returnValue(of([value]));
      api[item.remove].and.returnValue(throwError(() => new Error('Item is used by a workflow job.')));
      api.getWorkflowGroupMembers.and.returnValue(of([]));
      api.getUsers.and.returnValue(of({response: {status: 0, data: []}}));
      const ui = jasmine.createSpyObj<UIService>('UIService', ['showErrorDialogFromString', 'showInfoSnackBar']);
      const dialog = jasmine.createSpyObj<MatDialog>('MatDialog', ['open']);
      dialog.open.and.returnValue({afterClosed: () => of('yes')} as any);
      await TestBed.configureTestingModule({imports: [item.component, TranslateModule.forRoot()],
        providers: [provideRouter([]), provideNoopAnimations(), {provide: ApiService, useValue: api},
          {provide: AuthService, useValue: {user: {wfCreateJobFunction: true}}}, {provide: UIService, useValue: ui},
          {provide: MatDialog, useValue: dialog}, {provide: UserSettings, useValue: {appearance: 'fill'}}]}).compileComponents();
      const fixture = TestBed.createComponent(item.component as any);
      fixture.detectChanges();
      const component: any = fixture.componentInstance;
      component.selectedItem = value;
      component.remove(value);
      expect(component.items).toEqual([value]);
      expect(component.selectedItem).toEqual(value);
      expect(component.deleting).toBeFalse();
      expect(api[item.get]).toHaveBeenCalledTimes(1);
      expect(ui.showInfoSnackBar).not.toHaveBeenCalled();
      expect(ui.showErrorDialogFromString).toHaveBeenCalledOnceWith('Item is used by a workflow job.');
    });
  }
});
