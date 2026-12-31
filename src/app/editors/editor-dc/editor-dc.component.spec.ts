import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { DocumentItem } from '../../model/documentItem.model';
import { ApiService } from '../../services/api.service';
import { LayoutService } from '../../services/layout-service';
import { EditorDcComponent } from './editor-dc.component';

describe('EditorDcComponent', () => {
  let component: EditorDcComponent;
  let api: jasmine.SpyObj<ApiService>;
  let selected: ReturnType<typeof signal<DocumentItem>>;
  let refresh: Subject<any>;
  let requests: Subject<string>[];

  beforeEach(() => {
    TestBed.configureTestingModule({});
    selected = signal({pid: 'uuid:first'} as DocumentItem);
    refresh = new Subject();
    requests = [];
    api = jasmine.createSpyObj('ApiService', ['getDc']);
    api.getDc.and.callFake(() => {
      const request = new Subject<string>();
      requests.push(request);
      return request;
    });
    const layout = {lastSelectedItem: selected, batchId: '42',
      shouldRefreshSelectedItem: () => refresh} as unknown as LayoutService;
    component = TestBed.runInInjectionContext(() => new EditorDcComponent(layout, api));
    TestBed.flushEffects();
  });

  it('loads the selected object with its import batch and refreshes saved metadata', () => {
    expect(api.getDc).toHaveBeenCalledWith('uuid:first', '42');
    requests[0].next('<dc/>');
    expect(component.xml).toBe('<dc/>');
    refresh.next({});
    expect(component.state).toBe('loading');
    expect(component.xml).toBe('');
    expect(api.getDc).toHaveBeenCalledTimes(2);
  });

  it('cancels the old request when another object is selected', () => {
    selected.set({pid: 'uuid:second'} as DocumentItem);
    TestBed.flushEffects();
    requests[1].next('<second/>');
    requests[0].next('<first/>');
    expect(component.xml).toBe('<second/>');
  });

  it('clears stale XML on failure and does not request unsaved objects', () => {
    requests[0].error(new Error('Unavailable'));
    expect(component.state).toBe('error');
    expect(component.xml).toBe('');
    selected.set({pid: 'uuid:unsaved', notSaved: true} as DocumentItem);
    TestBed.flushEffects();
    expect(component.state).toBe('none');
    expect(api.getDc).toHaveBeenCalledTimes(1);
  });
});
