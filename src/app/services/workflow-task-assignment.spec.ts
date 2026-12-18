import { HttpClient } from '@angular/common/http';
import { of } from 'rxjs';
import { Task } from '../model/workflow.model';
import { ApiService } from './api.service';
import { Configuration } from '../shared/configuration';
import { JobComponent } from '../pages/workflow2/job/job.component';
import { TaskComponent } from '../pages/workflow/task/task.component';

describe('Workflow assignment and completion separation', () => {
  function setup() {
    const http = jasmine.createSpyObj<HttpClient>('HttpClient', ['get', 'put']);
    return {http, api: new ApiService(http, {proarcUrl: '/api'} as Configuration)};
  }
  const result = (task: any) => ({response: {status: 0, data: [task]}});

  it('omits server managed completion and assignment fields from ordinary edits without changing the source', () => {
    const {http, api} = setup();
    const task = {id: 42, timestamp: 100, state: 'FINISHED', ownerId: 9, ownerName: 'Finisher', assigneeUserId: 2, assigneeGroupId: 3};
    http.put.and.returnValue(of(result(task)));
    api.saveWorkflowTask(task).subscribe();
    expect(http.put.calls.mostRecent().args[1]).toEqual({id: 42, timestamp: 100, state: 'FINISHED'});
    expect(task.ownerId).toBe(9);
    expect(task.assigneeUserId).toBe(2);
  });

  it('rejects a response that uses the completion user as the assignee', () => {
    const {http, api} = setup();
    const task = {id: 42, timestamp: 100, ownerId: 2} as Task;
    http.put.and.returnValue(of(result(task)));
    api.setWorkflowTaskUser(task, 2).subscribe({next: () => fail('Accepted legacy owner field'), error: error => expect(error).toBeTruthy()});
  });

  it('uses each latest task timestamp for bulk assignments before saving task state', () => {
    const {http, api} = setup();
    http.get.and.callFake((url: string): any => {
      const id = Number(url.split('=')[1]);
      return of(result({id, timestamp: id * 100, ownerId: 9}));
    });
    http.put.and.callFake((url: string, body: any): any => {
      if (url.endsWith('/tasks/user')) {
        const id = Number(body.get('taskId'));
        return of(result({id, timestamp: id * 100 + 1, assigneeUserId: 2, ownerId: 9}));
      }
      return of({response: {status: 0, data: []}});
    });
    api.saveWorkflowTasks({ids: [1, 2], state: 'FINISHED', ownerId: 2}, 2).subscribe();
    expect(http.put.calls.count()).toBe(3);
    expect(http.put.calls.argsFor(0)[1].get('timestamp')).toBe('100');
    expect(http.put.calls.argsFor(1)[1].get('timestamp')).toBe('200');
    expect(http.put.calls.mostRecent().args[0]).toContain('/workflow/editorTasks');
    expect(http.put.calls.mostRecent().args[1]).toEqual({ids: [1, 2], state: 'FINISHED'});
  });

  it('stops bulk state edits when assignment fails', () => {
    const {http, api} = setup();
    http.get.and.returnValue(of(result({id: 1, timestamp: 100})));
    http.put.and.returnValue(of({response: {status: -1, errorMessage: 'Stale timestamp'}}));
    api.saveWorkflowTasks({ids: [1, 2], state: 'FINISHED'}, 2).subscribe({next: () => fail('Ignored failure'), error: error => expect(error.message).toBe('Stale timestamp')});
    expect(http.get.calls.count()).toBe(1);
    expect(http.put.calls.count()).toBe(1);
    expect(http.put.calls.first().args[0]).toContain('/tasks/user');
  });

  it('keeps assignment untouched by default and supports explicitly clearing it', () => {
    const {http, api} = setup();
    http.put.and.returnValue(of({response: {status: 0, data: []}}));
    api.saveWorkflowTasks({ids: [1], state: 'STARTED'}).subscribe();
    expect(http.get).not.toHaveBeenCalled();
    http.get.and.returnValue(of(result({id: 1, timestamp: 100, ownerId: 9})));
    http.put.and.callFake((url: string): any => of(result({id: 1, timestamp: 101, assigneeUserId: null, ownerId: 9})));
    api.saveWorkflowTasks({ids: [1]}, null).subscribe();
    const assignment = http.put.calls.allArgs().find(args => args[0].endsWith('/tasks/user'));
    expect(assignment[1].has('userId')).toBeFalse();
  });

  it('updates current, selected and timeline projections without overwriting the completion user', () => {
    const current = {id: 42, timestamp: 100, ownerId: 9, ownerName: 'Finisher', assigneeUserId: 1, assigneeGroupId: 3} as Task;
    const host = Object.assign(Object.create(JobComponent.prototype), {currentTask: current, selectedTask: {...current, parameters: [{value: 'draft'}]}, tasks: [{...current}]});
    host.userAssigned({...current, ownerId: 999, assigneeUserId: 2, timestamp: 200});
    for (const task of [host.currentTask, host.selectedTask, host.tasks[0]]) {
      expect(task.assigneeUserId).toBe(2);
      expect(task.assigneeGroupId).toBe(3);
      expect(task.ownerId).toBe(9);
      expect(task.timestamp).toBe(200);
    }
    expect(host.currentTask).not.toBe(current);
    expect(host.selectedTask.parameters).toEqual([{value: 'draft'}]);
  });

  it('updates a selected historical task when there is no current task', () => {
    const selected = {id: 42, ownerId: 9, assigneeGroupId: 3, timestamp: 100} as Task;
    const host = Object.assign(Object.create(JobComponent.prototype), {selectedTask: selected, tasks: [selected]});
    host.groupAssigned({...selected, assigneeGroupId: null, timestamp: 200});
    expect(host.currentTask).toBeUndefined();
    expect(host.selectedTask.assigneeGroupId).toBeNull();
    expect(host.selectedTask.ownerId).toBe(9);
  });

  it('filters My tasks by assigned user rather than completion user', () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['getWorkflowTasks']);
    api.getWorkflowTasks.and.returnValue(of({response: {data: []}}));
    const host = {api, auth: {getUserId: () => 9}, workflowTasksSort: {}, workflowTasksFilters: {}, onlyMyTasks: true, selectTask: () => {}};
    TaskComponent.prototype.getTasks.call(host);
    expect(api.getWorkflowTasks.calls.first().args[0]).toContain('assigneeUserId=9');
    expect(api.getWorkflowTasks.calls.first().args[0]).not.toContain('ownerId=');
  });
  function loadCurrent(tasks: Partial<Task>[], nextTaskRecordId?: number) {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['getWorkflowTasks']);
    api.getWorkflowTasks.and.returnValue(of({response: {data: tasks}}));
    const host = {api, job: {id: 1, nextTaskRecordId}, currentTask: undefined as Task | undefined, tasks: [] as Task[]};
    JobComponent.prototype.getTasks.call(host);
    return host;
  }

  it('resolves an assignable current task when the job has no task record ID', () => {
    const tasks = [
      {id: 1, state: 'FINISHED', order: 0},
      {id: 2, state: 'WAITING', order: 1},
      {id: 3, state: 'READY', order: 2, timestamp: 100, profileLabel: 'Scan'}
    ];
    const host = loadCurrent(tasks);
    expect(host.currentTask).toBe(tasks[2] as Task);
    expect(host.currentTask.timestamp).toBe(100);
    expect(host.tasks).toEqual(tasks as Task[]);
  });

  it('prefers started tasks, then task order and ID, without reordering the timeline', () => {
    const tasks = [
      {id: 1, state: 'READY', order: 0},
      {id: 3, state: 'STARTED', order: null},
      {id: 5, state: 'STARTED', order: 2},
      {id: 4, state: 'STARTED', order: 2}
    ];
    const host = loadCurrent(tasks);
    expect(host.currentTask.id).toBe(4);
    expect(host.tasks.map(task => task.id)).toEqual([1, 3, 5, 4]);
  });

  it('keeps an explicit task record ID authoritative', () => {
    const host = loadCurrent([{id: 1, state: 'STARTED'}, {id: 2, state: 'READY'}], 2);
    expect(host.currentTask.id).toBe(2);
  });

  it('does not assign a completed, canceled or blocked task as the current step', () => {
    const host = loadCurrent([{id: 1, state: 'FINISHED'}, {id: 2, state: 'WAITING'}, {id: 3, state: 'CANCELED'}]);
    expect(host.currentTask).toBeUndefined();
  });
});
