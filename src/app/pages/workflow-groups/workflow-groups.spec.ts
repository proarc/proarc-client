import { HttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { of, Subject, throwError } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { Configuration } from '../../shared/configuration';
import { UserSettings } from '../../shared/user-settings';
import { User } from '../../model/user.model';
import { WorkflowGroupMembersComponent } from './workflow-group-members.component';
import { UserWorkflowGroupsComponent } from '../admin/edit-user/user-workflow-groups.component';

describe('Workflow groups API', () => {
  let http: jasmine.SpyObj<HttpClient>;
  let api: ApiService;
  beforeEach(() => {
    http = jasmine.createSpyObj('HttpClient', ['get', 'post', 'put', 'delete']);
    [http.get, http.post, http.put, http.delete].forEach(method => method.and.returnValue(of({response: {status: 0, data: []}})));
    api = new ApiService(http, {proarcUrl: '/api'} as Configuration);
  });
  it('encodes group fields and preserves the optimistic lock on edits', () => {
    api.updateWorkflowGroup({id: 7, timestamp: 123, label: 'Old'}, {label: ' A&B + C ', hint: 'a=b', note: 'line 1\nline 2'}).subscribe();
    const [url, body] = http.put.calls.mostRecent().args;
    expect(url).toBe('/api/rest/v2/workflow/collaboration/groups');
    const params = new URLSearchParams(body.toString());
    expect(params.get('label')).toBe('A&B + C');
    expect(params.get('note')).toBe('line 1\nline 2');
    expect(params.get('id')).toBe('7');
    expect(params.get('timestamp')).toBe('123');
  });
  it('uses the group and user IDs for membership mutations', () => {
    api.addWorkflowGroupMember(7, 9).subscribe();
    const [url, body] = http.post.calls.mostRecent().args;
    expect(url).toBe('/api/rest/v2/workflow/collaboration/groups/members');
    expect(new URLSearchParams(body.toString()).get('userId')).toBe('9');
    expect(new URLSearchParams(body.toString()).get('groupId')).toBe('7');
    api.removeWorkflowGroupMember(7, 9).subscribe();
    expect(http.delete.calls.mostRecent().args[1].params).toEqual({groupId: 7, userId: 9});
  });
  it('filters workflow groups by the selected user', () => {
    api.getUserWorkflowGroups(9).subscribe();
    const [url, options] = http.get.calls.mostRecent().args;
    expect(url).toBe('/api/rest/v2/workflow/collaboration/groups');
    expect(options.params).toEqual({userId: 9});
  });
  it('does not report server application errors as successful mutations', () => {
    http.post.and.returnValue(of({response: {status: -1, errorMessage: 'Denied'}}));
    api.addWorkflowGroupMember(7, 9).subscribe({next: () => fail('Unexpected success'), error: error => expect(error.message).toBe('Denied')});
  });
});

describe('User workflow group membership', () => {
  const translator = {currentLang: 'cs'} as TranslateService;

  it('sorts both columns, handles missing descriptions and restores the original order', () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['getUserWorkflowGroups']);
    const component = new UserWorkflowGroupsComponent(api, translator);
    component.groups = [
      {id: 1, timestamp: 1, label: 'Žáci', hint: 'Záznamy'},
      {id: 2, timestamp: 1, label: 'Archiváři'},
      {id: 3, timestamp: 1, label: 'Čtenáři', hint: 'Archiv'}
    ];
    component.sortGroups({active: 'label', direction: 'asc'});
    expect(component.sortedGroups.map(group => group.id)).toEqual([2, 3, 1]);
    component.sortGroups({active: 'hint', direction: 'desc'});
    expect(component.sortedGroups.map(group => group.id)).toEqual([1, 3, 2]);
    component.sortGroups({active: 'hint', direction: ''});
    expect(component.sortedGroups.map(group => group.id)).toEqual([1, 2, 3]);
  });
  it('clears the previous user groups and discards late responses when the user changes', () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['getUserWorkflowGroups']);
    const late = new Subject<any[]>();
    api.getUserWorkflowGroups.and.returnValue(late);
    const component = new UserWorkflowGroupsComponent(api, translator);
    component.userId = 1;
    component.ngOnChanges();
    api.getUserWorkflowGroups.and.returnValue(of([{id: 7, timestamp: 1, label: 'Second user group'}]));
    component.userId = 2;
    component.ngOnChanges();
    late.next([{id: 8, label: 'First user group'}]);
    expect(api.getUserWorkflowGroups).toHaveBeenCalledWith(2);
    expect(component.groups.map(group => group.id)).toEqual([7]);
    component.ngOnDestroy();
  });

  it('distinguishes a failed lookup from an empty membership and supports retry', () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['getUserWorkflowGroups']);
    api.getUserWorkflowGroups.and.returnValue(throwError(() => new Error('Offline')));
    const component = new UserWorkflowGroupsComponent(api, translator);
    component.userId = 1;
    component.ngOnChanges();
    expect(component.failed).toBeTrue();
    expect(component.loading).toBeFalse();
    api.getUserWorkflowGroups.and.returnValue(of([]));
    component.load();
    expect(component.failed).toBeFalse();
    expect(component.groups).toEqual([]);
    component.ngOnDestroy();
  });
});

describe('Workflow group members', () => {
  let api: jasmine.SpyObj<ApiService>;
  const users = [{userId: 1, name: 'one'}, {userId: 2, name: 'two'}] as User[];
  beforeEach(async () => {
    api = jasmine.createSpyObj('ApiService', ['getUsers', 'getWorkflowGroupMembers', 'addWorkflowGroupMember', 'removeWorkflowGroupMember']);
    api.getUsers.and.returnValue(of(users));
    api.getWorkflowGroupMembers.and.returnValue(of([1]));
    api.addWorkflowGroupMember.and.returnValue(of([1, 2]));
    api.removeWorkflowGroupMember.and.returnValue(of([]));
    await TestBed.configureTestingModule({imports: [WorkflowGroupMembersComponent, TranslateModule.forRoot()], providers: [
      provideNoopAnimations(), {provide: ApiService, useValue: api}, {provide: UserSettings, useValue: {appearance: 'fill'}}
    ]}).compileComponents();
  });
  function create() {
    const fixture = TestBed.createComponent(WorkflowGroupMembersComponent);
    fixture.componentRef.setInput('group', {id: 7, label: 'Team', timestamp: 1});
    fixture.componentRef.setInput('canManage', true);
    fixture.detectChanges();
    return fixture;
  }
  it('renders members, excludes existing members and applies the returned membership', () => {
    const fixture = create();
    const component = fixture.componentInstance;
    expect(fixture.nativeElement.textContent).toContain('one');
    expect(component.availableUsers).toEqual([users[1]]);
    component.changeMember(2, true);
    expect(api.addWorkflowGroupMember).toHaveBeenCalledOnceWith(7, 2);
    expect(component.memberIds).toEqual([1, 2]);
    component.changeMember(1, false);
    expect(api.removeWorkflowGroupMember).toHaveBeenCalledOnceWith(7, 1);
    expect(component.memberIds).toEqual([]);
  });
  it('protects membership actions for read-only users and during parent operations', () => {
    const fixture = create();
    fixture.componentRef.setInput('canManage', false);
    fixture.detectChanges();
    fixture.componentInstance.changeMember(2, true);
    fixture.componentInstance.changeMember(1, false);
    expect(fixture.nativeElement.querySelector('.member-form')).toBeNull();
    expect(api.addWorkflowGroupMember).not.toHaveBeenCalled();
    expect(api.removeWorkflowGroupMember).not.toHaveBeenCalled();
    fixture.componentRef.setInput('canManage', true);
    fixture.componentRef.setInput('blocked', true);
    fixture.detectChanges();
    fixture.componentInstance.changeMember(2, true);
    expect(api.addWorkflowGroupMember).not.toHaveBeenCalled();
  });
  it('discards late responses when the selected group changes', () => {
    const late = new Subject<number[]>();
    api.getWorkflowGroupMembers.and.returnValue(late);
    const fixture = create();
    api.getWorkflowGroupMembers.and.returnValue(of([2]));
    fixture.componentRef.setInput('group', {id: 8, label: 'Other', timestamp: 1});
    fixture.detectChanges();
    late.next([1]);
    late.complete();
    expect(fixture.componentInstance.memberIds).toEqual([2]);
  });
  it('retains membership and allows retry after a failed mutation', () => {
    const fixture = create();
    api.addWorkflowGroupMember.and.returnValue(throwError(() => new Error('Offline')));
    fixture.componentInstance.changeMember(2, true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('Offline');
    expect(fixture.componentInstance.memberIds).toEqual([1]);
    expect(fixture.componentInstance.saving).toBeFalse();
  });
});
