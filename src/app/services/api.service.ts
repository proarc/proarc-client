import { NotificationPreferences } from '../model/notification-preferences.model';
import { AppNotification, NotificationGroup } from '../model/notification.model';
import { WorkflowConversation } from '../model/workflow-conversation.model';
import { PackageExportResult } from '../model/export-statistic.model';
import { ArticleExportResult } from '../model/article-export.model';
import { ExportFilters, ExportOptions, ExportStatistic } from '../model/export-statistic.model';
import { ProductivityStatistic } from '../model/productivity-statistic.model';
import { ModelStatistic } from '../model/model-statistic.model';
import { CurrentUsage, UsageHistory } from '../model/server-usage';

import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { EMPTY, from, Observable, of, throwError } from 'rxjs';
import { catchError, concatMap, expand, finalize, map, reduce, toArray } from 'rxjs/operators';
import { Configuration } from '../shared/configuration';
import { ProArc } from '../utils/proarc';
import { Profile } from '../model/profile.model';
import { Atm } from '../model/atm.model';
import { AudioPage } from '../model/audioPage.model';
import { Batch } from '../model/batch.model';
import { Catalogue } from '../model/catalogue.model';
import { Device } from '../model/device.model';
import { DocumentItem } from '../model/documentItem.model';
import { Mods } from '../model/mods.model';
import { Note } from '../model/note.model';
import { Ocr } from '../model/ocr.model';
import { Page } from '../model/page.model';
import { User } from '../model/user.model';
import { UserDirectoryEntry } from '../model/user-directory-entry.model';
import { Task, WorkFlow } from '../model/workflow.model';
import { WorkflowGroup, WorkflowGroupInput } from '../model/workflow-group.model';
import { WorkflowLabel, WorkflowLabelInput } from '../model/workflow-label.model';
import { WorkflowMilestone, WorkflowMilestoneInput, WorkflowMilestoneJob } from '../model/workflow-milestone.model';
import { Metadata } from '../model/metadata.model';
import { AudioPagesUpdateHolder } from '../editors/editor-audioPages/editor-audioPages.component';
import { PageUpdateHolder } from './layout-service';
import { PeroModel } from '../model/pero.model';
import { OcrDefaults, OcrOptions, TuzkaOcrDomain } from '../model/ocr-options.model';
import { MetakatModel } from '../model/metakat.model';
import { ObjectDistributionRequest } from '../model/object-distribution.model';
import { Software, SoftwarePage } from '../model/software.model';
import { DublinCore } from '../model/dublin-core.model';

@Injectable()
export class ApiService {

  constructor(
    private http: HttpClient,
    public config: Configuration) {
  }

  openAuthenticated(url: string, targetName = '_blank') {
    const popup = window.open('', targetName);
    return this.http.get(url, { responseType: 'blob' }).subscribe({
      next: blob => {
        const objectUrl = URL.createObjectURL(blob);
        if (popup) popup.location.href = objectUrl;
        setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
      },
      error: () => popup?.close()
    });
  }

  public getServerUsage(): Observable<CurrentUsage> {
    return this.get('statistics/server-usage').pipe(map((result: any) => {
      if (result.response?.status !== 0 || !result.response?.data?.[0]) throw new Error('Server usage unavailable');
      return result.response.data[0] as CurrentUsage;
    }));
  }

  public getServerUsageHistory(): Observable<UsageHistory> {
    return this.get('statistics/server-usage/history').pipe(map((result: any) => {
      if (result.response?.status !== 0 || !result.response?.data?.[0]) throw new Error('Server usage history unavailable');
      return result.response.data[0] as UsageHistory;
    }));
  }

  private getLang(): string {
    const lang = localStorage.getItem('lang');
    if (lang) {
      return lang;
    } else {
      return 'cs';
    }
  }

  getModelStatistics(active = true, respectOrganization = false): Observable<ModelStatistic[]> {
    return this.get('statistics/models', { active, respectOrganization }).pipe(
      map((result: any) => {
        if (result.response?.status !== 0 || !Array.isArray(result.response.data)) {
          throw new Error('Invalid model statistics response');
        }
        return result.response.data as ModelStatistic[];
      })
    );
  }

  getProductivityStatistics(usernames: string[], dateFrom: string, dateTo: string, models: string[], respectOrganization: boolean, siglas: string[] = []): Observable<ProductivityStatistic> {
    return this.get('statistics/productivity', { username: usernames, dateFrom, dateTo, model: models, sigla: siglas, respectOrganization }).pipe(
      map((result: any) => {
        if (result.response?.status !== 0 || !Array.isArray(result.response.data) || result.response.data.length !== 1) {
          throw new Error('Invalid productivity statistics response');
        }
        return result.response.data[0] as ProductivityStatistic;
      })
    );
  }

  getExportStatistics(filters: ExportFilters, respectOrganization: boolean): Observable<ExportStatistic> {
    return this.get('statistics/exports', {
      username: filters.usernames, dateFrom: filters.dateFrom, dateTo: filters.dateTo, model: filters.models,
      exportType: filters.exportTypes, device: filters.devices, software: filters.software, sigla: filters.siglas,
      unique: filters.unique, groupBy: filters.groupBy, respectOrganization
    }).pipe(map((result: any) => {
      if (result.response?.status !== 0 || !Array.isArray(result.response.data) || result.response.data.length !== 1) {
        throw new Error('Invalid export statistics response');
      }
      return result.response.data[0] as ExportStatistic;
    }));
  }

  getProductivityStatisticsOptions(respectOrganization: boolean): Observable<{ sigla: string[] }> {
    return this.get('statistics/productivity/options', { respectOrganization }).pipe(map((result: any) => {
      if (result.response?.status !== 0 || !Array.isArray(result.response.data) || result.response.data.length !== 1) {
        throw new Error('Invalid productivity filter response');
      }
      return result.response.data[0] as { sigla: string[] };
    }));
  }

  getArticleExportStatistics(filters: ExportFilters, respectOrganization: boolean, offset = 0, limit = 50): Observable<ArticleExportResult> {
    return this.get('statistics/exports/articles', {
      dateFrom: filters.dateFrom, dateTo: filters.dateTo, username: filters.usernames,
      model: filters.models, exportType: filters.exportTypes, sigla: filters.siglas,
      respectOrganization, unique: filters.unique, offset, limit
    }).pipe(map((result: any) => {
      if (result.response?.status !== 0 || !Array.isArray(result.response.data) || result.response.data.length !== 1) {
        throw new Error('Invalid article export statistics response');
      }
      return result.response.data[0] as ArticleExportResult;
    }));
  }

  getPackageExportStatistics(filters: ExportFilters, respectOrganization: boolean, offset = 0, limit = 50): Observable<PackageExportResult> {
    return this.get('statistics/exports/packages', {
      username: filters.usernames, dateFrom: filters.dateFrom, dateTo: filters.dateTo, model: filters.models,
      exportType: filters.exportTypes, device: filters.devices, software: filters.software, sigla: filters.siglas,
      unique: filters.unique, respectOrganization, offset, limit
    }).pipe(map((result: any) => {
      if (result.response?.status !== 0 || !Array.isArray(result.response.data) || result.response.data.length !== 1) {
        throw new Error('Invalid package export statistics response');
      }
      return result.response.data[0] as PackageExportResult;
    }));
  }

  getExportStatisticsOptions(respectOrganization: boolean, articles = false): Observable<ExportOptions> {
    return this.get('statistics/exports/options', { respectOrganization, articles }).pipe(map((result: any) => {
      if (result.response?.status !== 0 || !Array.isArray(result.response.data) || result.response.data.length !== 1) {
        throw new Error('Invalid export filter response');
      }
      return result.response.data[0] as ExportOptions;
    }));
  }

  public getApiUrl(): string {
    return this.config.proarcUrl + `/rest/v2/`
  }

  private get(path: string, params = {}, acceptLanguage: string = this.getLang()): Observable<Object> {
    const headers = new HttpHeaders({
      'Accept-Language': acceptLanguage
    })
    return this.http.get(encodeURI(`${this.getApiUrl()}${path}`), { params: params, headers })
      .pipe(map((r: any) => {
        if (r.response?.status === -1) {
          r.response.errors = { path: [{ errorMessage: r.response.errorMessage }] };
        }
        return r;

      }))
      .pipe(finalize(() => this.stopLoading()))
      .pipe(catchError(err => this.handleError(err, this)));
  }

  private head(path: string, params = {}): Observable<Object> {
    return this.http.head(encodeURI(`${this.getApiUrl()}${path}`), { params: params }).pipe(
      finalize(() => this.stopLoading())
    ).pipe(catchError(this.handleError));
  }

  private put(path: string, body: any, options: any = null): Observable<Object> {
    if (!options) {
      options = {
        headers: new HttpHeaders({
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'Accept-Language': 'cs'
        })
      };
    }
    return this.http.put(encodeURI(`${this.getApiUrl()}${path}`), body, options)
      .pipe(map((r: any) => {
        if (r.response?.status === -1) {
          r.response.errors = { path: [{ errorMessage: r.response.errorMessage }] };
        }
        return r;

      }))
      .pipe(
        finalize(() => this.stopLoading())
      ).pipe(catchError(this.handleError));
  }

  private post(path: string, body: any, options: any = null): Observable<Object> {
    if (!options) {
      options = {
        headers: new HttpHeaders({
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'Accept-Language': this.getLang()
        })
      };
    }
    return this.http.post(encodeURI(`${this.getApiUrl()}${path}`), body, options)
      .pipe(map((r: any) => {
        if (r.response?.status === -1) {
          r.response.errors = [{ errorMessage: r.response.errorMessage }];
        }
        return r;

      }))
      .pipe(finalize(() => this.stopLoading()))
      .pipe(catchError(err => this.handleError(err, this)));
  }

  private delete(path: string, params = {}): Observable<Object> {
    return this.http.delete(encodeURI(`${this.getApiUrl()}${path}`), { params: params })
      .pipe(map((r: any) => {
        if (r.response?.status === -1) {
          r.response.errors = { path: [{ errorMessage: r.response.errorMessage }] };
        }
        return r;

      }))
      .pipe(
        finalize(() => this.stopLoading())
      ).pipe(catchError(err => this.handleError(err, this)));
  }

  private request(method: string, path: string, params = {}, body: any): Observable<Object> {
    return this.http.request(method, encodeURI(`${this.getApiUrl()}${path}`), { params, body })
      .pipe(map((r: any) => {
        if (r.response?.status === -1) {
          r.response.errors = { path: [{ errorMessage: r.response.errorMessage }] };
        }
        return r;

      }))
      .pipe(
        finalize(() => this.stopLoading())
      ).pipe(catchError(err => this.handleError(err, this)));
  }

  private handleError(error: HttpErrorResponse, me: any) {
    //  console.log(error);
    if (error.status === 0) {
      // A client-side or network error occurred. Handle it accordingly.
      console.error('An error occurred:', error.error);
    } else if (error.status === 503 || error.status === 504) {
      // Forbiden. Redirect to login
      console.log("Service Unavailable");
      const url = me.router.routerState.snapshot.url;
      if (me.router) {
        me.router.navigate(['/login'], { url: url, err: '503' });
      }
    } else if (error.status === 403) {
      // Forbiden. Redirect to login
      console.log("Forbiden");
      // const url = me.router.routerState.snapshot.url;
      // if (me.router) {
      //   me.router.navigate(['/login'], {url: url});
      // }
    } else {
      console.error(
        `Backend returned code ${error.status}, body was: `, error.error);
    }
    // Return an observable with a user-facing error message.
    // return throwError({'status':error.status, 'message': error.message});
    return of({ response: { 'status': error.status, 'message': error.message, 'errors': [error.error] } });
  }

  private cdkSpinnerCreate() {
    // return this.overlay.create({
    //   hasBackdrop: true,
    //   // backdropClass: 'dark-backdrop',
    //   positionStrategy: this.overlay.position()
    //     .global()
    //     .centerHorizontally()
    //     .centerVertically()
    // })
  }

  showLoading() {
    // this.numLoading++;
    // if (!this.spinnerTopRef.hasAttached()) {
    //   this.spinnerTopRef.attach(new ComponentPortal(MatSpinner))
    // }
  }

  stopLoading() {
    // this.numLoading--;
    // if (this.numLoading === 0 && this.spinnerTopRef.hasAttached()) {
    //   this.spinnerTopRef.detach();
    // }
  }

  registerUrnnbn(resolver: string, pids: string[]): Observable<any> {
    let data = `resolverId=${resolver}`;
    pids.forEach(pid => {
      data += `&pid=${pid}`;
    })
    return this.post('object/urnnbn', data);
  }

  successor(resolver: string, pid: string): Observable<any> {
    let data = `resolverId=${resolver}&pid=${pid}`;
    return this.post('object/urnnbn/createSuccessor', data);
  }


  invalidateLocal(pid: string): Observable<any> {
    let data = `pid=${pid}`;
    return this.post('object/urnnbn/invalidateLocal', data);
  }

  updateIdentifier(pid: string, resolver: string, identifier: string, operation: string): Observable<any> {
    let data = `pid=${pid}&resolverId=${resolver}&identifier=${identifier}&operation=${operation}`;
    return this.post('object/urnnbn/updateIdentifier', data);
  }

  invalidateRemote(resolver: string, urnnbn: string): Observable<any> {
    let data = `valueToDeactivate=${urnnbn}&resolverId=${resolver}`;
    return this.post('object/urnnbn/invalidateRemote', data);
  }

  newRegistration(pid: string, resolver: string): Observable<any> {
    let data = `pid=${pid}&resolverId=${resolver}`;
    return this.post('object/urnnbn/registerAgain', data);
  }

  createObject(data: string): Observable<any> {
    return this.post('object', data);
  }

  copyObject(pid: string, model: string): Observable<any> {
    let data = `model=${model}`;
    if (pid) {
      data = `${data}&pid=${pid}`;
    }
    return this.post('object/copyObject', data);
  }

  export(type: string, pids: string[], policy: string, ignoreMissingUrnNbn: boolean, krameriusInstance: string, cesnetLtpToken: string, licenseName: string,
    extendedType: string, noTifMessage: string, addInfoMessage: string, nightOnly: boolean, priority: string = 'medium', updateMods: boolean = false,
    collections: string[] = [], deleteRawScans: boolean = true, updateCatalog: boolean = false, confirmCesnetUpload: boolean = false): Observable<any> | undefined {
    let data = '';
    pids.forEach(pid => {
      data += `&pid=${pid}`;
    });
    data = `${data}&nightOnly=${nightOnly}&priority=${priority}`;
    if (ignoreMissingUrnNbn) {
      data = `${data}&ignoreMissingUrnNbn=true`;
    }
    let path = '';
    switch (type) {
      case ProArc.EXPORT_DATASTREAM_FULL: {
        data = `${data}&dsid=FULL`;
        path = 'export/datastream'
        break;
      }
      case ProArc.EXPORT_DATASTREAM_RAW: {
        data = `${data}&dsid=RAW`;
        path = 'export/datastream'
        break;
      }
      case ProArc.EXPORT_DATASTREAM_NDKUSER: {
        data = `${data}&dsid=ndkUser`;
        path = 'export/datastream'
        break;
      }
      case ProArc.EXPORT_KRAMERIUS: {
        data = `${data}&updateMods=${updateMods}&updateCatalog=${updateCatalog}`;
        collections.forEach(collection => {
          data += `&collection=${encodeURIComponent(collection)}`;
        });
        if (licenseName == null || "undefined" == licenseName) {
          data = `${data}&policy=policy:${policy}&krameriusInstance=${krameriusInstance}`;
        } else {
          data = `${data}&krameriusInstance=${krameriusInstance}&license=${licenseName}`;
        }
        // data = `${data}&policy=policy:${policy}&krameriusInstance=${krameriusInstance}&license=${licenseName}`;
        path = 'export/kramerius4'
        break;
      }
      case ProArc.EXPORT_KRAMERIUS_BAGIT: {
        path = 'export/kramerius4';
        data = `${data}&policy=policy:${policy}&krameriusInstance=local&isBagit=true`;
        break;
      }
      case ProArc.EXPORT_ARCHIVE: {
        path = 'export/archive';
        data = `${data}&isBagit=false`;
        break;
      }
      case ProArc.EXPORT_ARCHIVE_BAGIT: {
        path = 'export/archive';
        data = `${data}&isBagit=true`;
        break;
      }
      case ProArc.EXPORT_ARCHIVE_CESNET_UPLOAD: {
        path = 'export/archive';
        data = `${data}&isBagit=true`;
        data = `${data}&ltpCesnet=true`;
        break;
      }
      case ProArc.EXPORT_ARCHIVE_OLDPRINT: {
        data = `${data}&package=STT&isBagit=false`;
        path = 'export/archive'
        break;
      }
      case ProArc.EXPORT_ARCHIVE_OLDPRINT_BAGIT: {
        data = `${data}&package=STT&isBagit=true`;
        path = 'export/archive'
        break;
      }
      case ProArc.EXPORT_ARCHIVE_OLDPRINT_CESNET_UPLOAD: {
        path = 'export/archive';
        data = `${data}&&package=STT`;
        data = `${data}&isBagit=true`;
        data = `${data}&ltpCesnet=true`;
        break;
      }
      case ProArc.EXPORT_NDK_PSP:
      case ProArc.EXPORT_NDK_SIP:
      case ProArc.EXPORT_NDK_OLDPRINT: {
        path = 'export/ndk';
        data = `${data}&isBagit=false`;
        break;
      }
      case ProArc.EXPORT_NDK_OLDPRINT_KRAMERIUS_UPLOAD:
      case ProArc.EXPORT_NDK_SIP_KRAMERIUS_UPLOAD:
      case ProArc.EXPORT_NDK_KRAMERIUS_UPLOAD: {
        data = `${data}&policy=policy:${policy}&krameriusInstance=${krameriusInstance}&license=${licenseName}&isBagit=false&updateCatalog=${updateCatalog}`;
        collections.forEach(collection => {
          data += `&collection=${encodeURIComponent(collection)}`;
        });
        path = 'export/ndk'
        break;
      }
      case ProArc.EXPORT_NDK_PSP_BAGIT:
      case ProArc.EXPORT_NDK_SIP_BAGIT:
      case ProArc.EXPORT_NDK_OLDPRINT_BAGIT: {
        path = 'export/ndk';
        data = `${data}&isBagit=true`;
        break;
      }
      case ProArc.EXPORT_NDK_PSP_CESNET_UPLOAD:
      case ProArc.EXPORT_NDK_SIP_CESNET_UPLOAD:
      case ProArc.EXPORT_NDK_OLDPRINT_CESNET_UPLOAD: {
        path = 'export/ndk';
        data = `${data}&ltpCesnet=true`;
        break;
      }
      case ProArc.EXPORT_CEJSH: {
        path = 'export/cejsh'
        break;
      }
      case ProArc.EXPORT_CROSSREF: {
        path = 'export/crossref'
        break;
      }
      case ProArc.EXPORT_KWIS: {
        data = `${data}&policy=policy:${policy}`;
        path = 'export/kwis'
        break;
      }
      case ProArc.EXPORT_ARCHIVE_EXTENDED: {
        path = 'export/archive';
        data = `${data}&extendedPackage=true`;
        if (extendedType === 'snkd') {
          data = `${data}&noTifMessage=${noTifMessage}`;
        }
        if (extendedType === 'pi') {
          data = `${data}&addInfoMessage=${addInfoMessage}`;
        }
        break;
      }
      case ProArc.EXPORT_ARCHIVE_STT_EXTENDED: {
        path = 'export/archive';
        data = `${data}&package=STT&extendedPackage=true`;
        if (extendedType === 'snkd') {
          data = `${data}&noTifMessage=${noTifMessage}`;
        }
        if (extendedType === 'pi') {
          data = `${data}&addInfoMessage=${addInfoMessage}`;
        }
        break;
      }
      case ProArc.EXPORT_ARCHIVE_EXTENDED_BAGIT: {
        path = 'export/archive';
        data = `${data}&isBagit=true&extendedPackage=true&deleteRawScans=${deleteRawScans}`;
        if (extendedType === 'snkd') {
          data = `${data}&noTifMessage=${noTifMessage}`;
        }
        if (extendedType === 'pi') {
          data = `${data}&addInfoMessage=${addInfoMessage}`;
        }
        break;
      }
      case ProArc.EXPORT_ARCHIVE_STT_EXTENDED_BAGIT: {
        path = 'export/archive';
        data = `${data}&package=STT&isBagit=true&extendedPackage=true&deleteRawScans=${deleteRawScans}`;
        if (extendedType === 'snkd') {
          data = `${data}&noTifMessage=${noTifMessage}`;
        }
        if (extendedType === 'pi') {
          data = `${data}&addInfoMessage=${addInfoMessage}`;
        }
        break;
      }


      default: return undefined;
    }
    if (confirmCesnetUpload && data.includes('&ltpCesnet=true')) {
      data += '&confirmCesnetUpload=true';
    }
    return this.post(path, data);
  }

  getRegistrars(): Observable<any> {
    return this.get('urnnbn');
  }

  // getImportFolders(profile: Profile, folder: string = null): Observable<Folder[]> {
  //   return this.get('import/folder', { profile: profile.id, folder: folder})
  //       .pipe(map(response => Folder.fromJsonArray(response['response']['data'])));
  // }

  getImportFolders(folder: string | null = null): Observable<any> {
    return this.get('import/folder', { folder: folder });

  }

  getImportProfiles(): Observable<Profile[]> {
    return this.get('profile', { profileGroup: 'import.profiles' })
      .pipe(map((response: any) => Profile.fromJsonArray(response['response']['data'])));
  }

  getPero(profileId?: string): Observable<PeroModel[]> {
    return this.getOcrValueMap<PeroModel>('valuemap/pero', profileId);
  }

  getTuzkaOcrDomains(profileId?: string): Observable<TuzkaOcrDomain[]> {
    return this.getOcrValueMap<TuzkaOcrDomain>('valuemap/tuzka', profileId);
  }

  getOcrDefaults(profileId?: string): Observable<OcrDefaults> {
    return this.getOcrValueMap<OcrDefaults>('valuemap/ocr', profileId).pipe(map(values => {
      const defaults = values[0];
      if (!defaults || !['pero', 'tuzka'].includes(defaults.ocrProvider)) throw new Error('OCR defaults unavailable');
      return defaults;
    }));
  }

  private getOcrValueMap<T>(path: string, profileId?: string): Observable<T[]> {
    return this.get(path, profileId ? {profile: profileId} : {}).pipe(map((result: any) => {
      const response = result?.response;
      const values = response?.data?.[0]?.values;
      if (response?.errors || response?.status < 0 || !Array.isArray(values)) {
        throw new Error('OCR models unavailable');
      }
      return values as T[];
    }));
  }

  getMetakat(): Observable<MetakatModel[]> {
    return this.get('valuemap/metakat')
      .pipe(map((response: any) => response['response']['data'][0]? response['response']['data'][0].values : []));
  }

  setParent(pid: string, dstParent: string): Observable<any> {
    const data = `pid=${pid}&parent=${dstParent}`;
    return this.post('object/member', data);
  }

  deleteParent(pid: string, parent: string): Observable<any> {
    const query = `object/member?pid=${pid}&parent=${parent}`;
    return this.delete(query);
  }

  relocateObjects(srcParent: string, dstParent: string, pids: string[]): Observable<any> {
    const httpOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json'
      })
    };
    const payload =
    {
      'srcPid': srcParent,
      'dstPid': dstParent,
      'pid': pids
    };
    return this.put('object/member/move', payload, httpOptions);
  }

  distributeObjectMembers(payload: ObjectDistributionRequest): Observable<any> {
    const httpOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json',
        'Accept-Language': this.getLang()
      })
    };
    return this.put('object/member/distribute', payload, httpOptions);
  }



  purgeObjects() {
    return this.delete('object/purge');
  }

  deleteObjects(pids: string[], purge: boolean, nightOnly: boolean, batchId: any = null, hierarchy: boolean = true): Observable<any> | null {
    let url = '';
    let body: any = {};
    //let query = pids.map(pid => `pid=${pid}`).join('&');
    if (batchId) {
      url = `import/batch/item`;
      body.batchId = batchId;
      body.nightOnly = nightOnly;
      body.pid = pids;
      //query = `import/batch/item?batchId=${batchId}&${query}`;
    } else {
      url = `object`;
      body.purge = purge;
      body.nightOnly = nightOnly;
      body.hierarchy = hierarchy;
      body.restore = false;
      body.pid = pids;

      // query = `object?purge=${purge}&hierarchy=true&${query}`;
    }
    //return this.delete(query);
    return this.request('delete', url, {}, body);

  }

  restoreObject(pid: string, hierarchy: boolean, purge: boolean): Observable<any> {
    const query = `object?restore=true&hierarchy=${hierarchy}&purge=${purge}&pid=${pid}`;
    return this.delete(query);
  }

  lockObjects(pids: string[], model: string): Observable<any> {
    const data = `pid=${pids}&model=${model}`;
    const path = `object/lockObject`;
    return this.post(path, data);
  }

  unlockObjects(pids: string[], model: string): Observable<any> {
    const data = `pid=${pids}&model=${model}`;
    const path = `object/unlockObject`;
    return this.post(path, data);
  }


  convertPages(pid: string, model: string, type: string) {
    const data = `pid=${pid}&model=${model}`;
    const path = `object/${type}`;
    return this.post(path, data);
  }

  changeModel(pid: string, model: string, path: string) {
    const data = `pid=${pid}&model=${model}`;
    return this.post(path, data);
  }

  updateObjects(pid: string, model: string) {
    const data = `pid=${pid}&model=${model}`;
    const path = `object/updateAllObjectsObjects`;
    return this.post(path, data);
  }

  upgradeMods38(): Observable<any> {
    return this.post('object/upgradeMods38', null);
  }


  reindexPages(parentPid: string, pagePid: string, batchId: any = null, model: string): Observable<any> {
    let data = `parent=${parentPid}&pid=${pagePid}`;
    if (batchId) {
      data = `${data}&batchId=${batchId}`;
    }
    if (model) {
      data = `${data}&model=${model}`;
    }
    return this.put('object/reindexObjects', data);
  }

  getPage(pid: string, model: string, batchId: any = null): Observable<Page> {
    const editorId = model == 'model:page' ? 'proarc.mods.PageForm' : model;
    const params: any = { pid: pid, editorId: editorId };
    if (batchId) {
      params['batchId'] = batchId;
    }
    return this.get('object/mods/custom', params)
      .pipe(map((response: any) => Page.fromJson(response['response']['data'][0], model)));
  }

  getAudioPage(pid: string, model: string, batchId: any = null): Observable<AudioPage> {
    const editorId = model == 'model:page' ? 'proarc.mods.PageForm' : model;
    const params: any = { pid: pid, editorId: editorId };
    if (batchId) {
      params['batchId'] = batchId;
    }
    return this.get('object/mods/custom', params)
      .pipe(map((response: any) => AudioPage.fromJson(response['response']['data'][0], model)));
  }

  editPage(page: Page, batchId: any = null): Observable<any> {
    const editorId = page.model == 'model:page' ? 'proarc.mods.PageForm' : page.model;
    let data = `pid=${page.pid}&editorId=${editorId}&jsonData=${JSON.stringify(page.toJson())}&timestamp=${page.timestamp}`;
    if (batchId) {
      data = `${data}&batchId=${batchId}`;
    }
    return this.put('object/mods/custom', data);
  }

  editAudioPage(audioPage: AudioPage, batchId: any = null): Observable<any> {
    const editorId = audioPage.model == 'model:page' ? 'proarc.mods.PageForm' : audioPage.model;
    let data = `pid=${audioPage.pid}&editorId=${editorId}&jsonData=${JSON.stringify(audioPage.toJson())}&timestamp=${audioPage.timestamp}`;
    if (batchId) {
      data = `${data}&batchId=${batchId}`;
    }
    return this.put('object/mods/custom', data);
  }

  getAtm(pid: string, batchId: any = null): Observable<Atm> {
    const params: any = { pid: pid };
    if (batchId) {
      params['batchId'] = batchId;
    }
    return this.get('object/atm', params).pipe(map((response: any) => Atm.fromJson(response['response']['data'][0])));
  }

  editAtm(atm: Atm, batchId: any = null): Observable<any> {
    let data = `pid=${atm.pid}&device=${atm.device}&software=${encodeURIComponent(atm.software || 'null')}&status=${atm.status}&model=${atm.model}&userProcessor=${atm.userProcessor}&organization=${atm.organization}&donator=${atm.donator}&archivalCopies=${atm.archivalCopies}`;
    if (batchId) {
      data = `${data}&batchId=${batchId}`;
    }
    return this.put('object/atm', data);
  }

  // null leaves an assignment unchanged; the string 'null' removes it.
  editAtmDevices(pids: string[], device: string = null, software: string = null, batchId: string = null): Observable<any> {
    let data = new HttpParams();
    pids.forEach(pid => data = data.append('pid', pid));
    if (device !== null) {
      data = data.set('device', device);
    }
    if (software !== null) {
      data = data.set('software', software);
    }
    if (batchId) {
      data = data.set('batchId', batchId);
    }
    return this.put('object/atm', data);
  }

  getMetadata(pid: string): Observable<any> {
    return this.get('object/mods/plain', { pid: pid });
  }

  getDc(pid: string, batchId: string = null): Observable<string> {
    let params = new HttpParams().set('pid', pid);
    if (batchId != null) {
      params = params.set('batchId', batchId);
    }
    // The DC endpoint exposes a structured record; render its stored values as XML.
    return this.http.get(`${this.getApiUrl()}object/dc`, {
      params,
      headers: new HttpHeaders({ Accept: 'application/json', 'Accept-Language': this.getLang() })
    }).pipe(map(response => DublinCore.toXml(response)));
  }

  getMods(pid: string, batchId: any = null): Observable<any> {
    const params: any = { pid: pid };
    if (batchId) {
      params['batchId'] = batchId;
    }
    return this.get('object/mods/plain', params);
  }

  editMetadata(document: Metadata, ignoreValidation: boolean, catalogId: string): Observable<any> {
    return this.editModsXml(document.pid, document.toMods(), document.timestamp, document.standard, ignoreValidation);
  }

  editMods(mods: Mods, ignoreValidation: boolean, batchId: any = null, catalogId: string = null): Observable<Mods> {
    return this.editModsXml(mods.pid, mods.content, mods.timestamp, null, ignoreValidation, batchId, catalogId).pipe(map(response => Mods.fromJson(response['data'][0])));
  }

  editModsXml(pid: string, xml: string, timestamp: number, standard: string, ignoreValidation: boolean, batchId: any = null, catalogId: string = null): Observable<any> {
    let data = new HttpParams()
      .set('pid', pid)
      .set('ignoreValidation', ignoreValidation)
      .set('xmlData', xml)
      .set('timestamp', timestamp);
    if (standard) {
      data = data.set('standard', standard);
    }
    if (batchId) {
      data = data.set('batchId', batchId);
    }
    if (catalogId) {
      data = data.set('catalogId', catalogId);
    }
    return this.put('object/mods/custom', data).pipe(map((response: any) => response['response']));
  }


  getOcr(pid: string, batchId: any = null): Observable<Ocr> {
    const params: any = { pid: pid };
    if (batchId) {
      params['batchId'] = batchId;
    }
    return this.get('object/ocr', params).pipe(map((response: any) =>
      Ocr.fromJson(response['record'])));
  }

  editOcr(ocr: Ocr, batchId: any = null): Observable<Ocr> {
    let data = `pid=${ocr.pid}&content=${ocr.content}&timestamp=${ocr.timestamp}`;
    if (batchId) {
      data = `${data}&batchId=${batchId}`;
    }
    return this.put('object/ocr', data).pipe(map((response: any) => Ocr.fromJson(response['record'])));
  }

  generateAlto(pid: string, options: OcrOptions = {}): Observable<any> {
    const data = this.appendOcrOptions(`pid=${encodeURIComponent(pid)}&nightOnly=${!!options.nightOnly}`, options);
    return this.post('object/generateAlto', data);
  }

  private appendOcrOptions(data: string, options: OcrOptions = {}, legacyPeroId?: string): string {
    const engine = options.peroOcrEngine ?? legacyPeroId;
    const provider = options.ocrProvider || (engine != null && engine !== '' ? 'pero' : undefined);
    let params = new HttpParams();
    if (provider) params = params.set('ocrProvider', provider);
    if (provider === 'tuzka') {
      if (options.tuzkaOcrEngine) params = params.set('tuzkaOcrEngine', options.tuzkaOcrEngine);
    } else if (engine != null && engine !== '') {
      params = params.set('peroOcrEngine', engine);
    }
    const extra = params.toString();
    return extra ? data + '&' + extra : data;
  }


  getNote(pid: string, batchId: any = null): Observable<Note> {
    const params: any = { pid: pid };
    if (batchId) {
      params['batchId'] = batchId;
    }
    return this.get('object/privatenote', params).pipe(map((response: any) =>
      Note.fromJson(response['record'])));
  }

  editNote(note: Note, batchId: any = null): Observable<Note> {
    let data = `pid=${note.pid}&content=${note.content}&timestamp=${note.timestamp}`;
    if (batchId) {
      data = `${data}&batchId=${batchId}`;
    }
    return this.put('object/privatenote', data).pipe(map((response: any) => Note.fromJson(response['record'])));
  }


  deletePdf(pid: string, datastream: string): Observable<any> {
    let query = `object/dissemination?pid=${pid}&datastream=${datastream}`;
    return this.delete(query);
  }

  generatePdfA(pid: string) {
    let data = `pid=${pid}`;
    return this.post('object/generatePdfA', data);
  }

  uploadFile(file: File, pid: string, mime: string) {
    const formData: any = new FormData();
    formData.append('file', file);
    formData.append('mime', mime);
    formData.append('jsonErrors', true);
    formData.append('pid', pid);
    return this.post('object/dissemination', formData, {});
  }

  /** Emits one result per object, keeping uploads sequential and reporting partial failures. */
  uploadFileToObjects(file: File, pids: string[], mime: string): Observable<{pid: string, response: any}> {
    return from([...new Set(pids)]).pipe(
      concatMap(pid => this.uploadFile(file, pid, mime).pipe(
        catchError(error => of({response: {status: -1, errorMessage: error.message}})),
        map(response => ({pid, response}))
      ))
    );
  }

  getSearchResults(options: any = {}) { //model: string, query: string, queryField: string, page: number, sortField = 'lastCreated', sortAsc = false): Observable<[DocumentItem[], number]> {
    const params: any = {
      type: options['type'],
      _startRow: options['page'] * 100,
    };
    if (options['model'] !== 'all') {
      params['queryModel'] = options['model'];
    }
    if (options['ltpState']) params['ltpState'] = options['ltpState'];
    if (options['ltpId']) params['ltpId'] = options['ltpId'];
    if (options['typeOfResource']) {
      params['typeOfResource'] = options['typeOfResource'];
    }



    if (options['type'] === 'phrase') {
      if (options['query']) {
        params['phrase'] = options['query'];
        params['type'] = 'phrase';
      } else {
        params['type'] = 'advanced';
      }
    } else {
      params['type'] = options['type'];
    }


    if (options['type'] !== 'phrase') {

      if (options['organization'] && options['organization'] != '-') {
        params['organization'] = options['organization'];
      }
      if (options['owner'] && options['owner'] != '-') {
        params['owner'] = options['owner'];
      }
      if (options['processor'] && options['processor'] != '-') {
        params['processor'] = options['processor'];
      }
      if (options['queryLabel'] && options['queryLabel'] != '') {
        params['queryLabel'] = options['queryLabel'];
      }

      if (options['queryIdentifier'] && options['queryIdentifier'] != '') {
        params['queryIdentifier'] = options['queryIdentifier'];
      }

      if (options['queryCreator'] && options['queryCreator'] != '-') {
        params['queryCreator'] = options['queryCreator'];
      }
    }

    params['sortField'] = options['sortField'] || '';
    if (options['sortAsc']) {
      params['_sort'] = 'asc';
    } else {
      params['_sort'] = 'desc';
    }
    return this.get('object/search', params).pipe(map((response: any) => [DocumentItem.fromJsonArray(response['response']['data']), response['response']['totalRows']] as [DocumentItem[], number]));
  }

  getDocument(pid: string): Observable<DocumentItem> {
    const params = {
      root: pid
    };
    return this.get('object/member', params).pipe(map((response: any) => DocumentItem.fromJson(response['response']['data'][0])));
  }

  getParent(pid: string): Observable<DocumentItem> {
    const params = {
      type: 'parent',
      pid: pid
    };
    return this.get('object/search', params).pipe(map((response: any) => DocumentItem.fromJson(response['response']['data'][0])));
  }

  getRelations(parent: string): Observable<DocumentItem[]> {
    const params = {
      root: parent,
      parent: parent
    };
    return this.get('object/member', params).pipe(map((response: any) => response['response']['data'] ? DocumentItem.fromJsonArray(response['response']['data']) : []));
  }

  getBatchPages(id: string): Observable<any> {
    return this.get('import/batch/item', { batchId: id });
  }

  getBatchPage(id: string, pid: string): Observable<any> {
    return this.get('import/batch/item', { batchId: id, pid: pid });
  }

  getCatalogs(): Observable<Catalogue[]> {
    return this.get('bibliographies').pipe(map((response: any) => Catalogue.fromJsonArray(response['response']['data'])));
  }

  getCatalogsForUpdate(): Observable<any> {
    return this.get('bibliographies?allowUpdate=true');
  }

  retryCatalogUpdate(batchId: number): Observable<any> {
    return this.post('object/updateCatalogRecord/retry', 'batchId=' + batchId);
  }

  getCatalogUpdateModels(): Observable<any> {
    return this.get('export/catalogUpdateModels');
  }

  updateInSource(pid: string, catalogId: string) {
    let data = `pid=${pid}&catalogId=${catalogId}`;
    return this.post('object/updateCatalogRecord', data);

  }

  getAuthorityCatalogs(): Observable<Catalogue[]> {
    return this.get('authorities').pipe(map((response: any) => Catalogue.fromJsonArray(response['response']['data'])));
  }

  getCatalogSearchResults(type: string, catalog: string, field: string, query: string, modsLanguage: string): Observable<any> {
    const params: any = {
      catalog: catalog,
      fieldName: field,
      value: query
    };
    let resource = 'bibliographies';
    if (type == 'authors') {
      resource = 'authorities';
      params['type'] = 'ALL';
    }
    return this.get(`${resource}/query`, params, modsLanguage);
  }

  getDevices(): Observable<Device[]> {
    return this.get('device').pipe(map((response: any) => Device.fromJsonArray(response['response']['data'])));
  }

  getSoftwarePage(model: string, startRow = 0, size = 25): Observable<SoftwarePage> {
    return this.get('software', { model, _startRow: startRow, _size: size }).pipe(map((result: any) => {
      const response = result.response;
      this.checkSoftwareResponse(response);
      return {
        items: (response.data || []).map((item: any) => Software.fromJson(item)),
        startRow: response.startRow || 0,
        endRow: response.endRow ?? -1,
        totalRows: response.totalRows || 0
      };
    }));
  }

  getAllSoftware(model: string): Observable<Software[]> {
    const size = 1000;
    return this.getSoftwarePage(model, 0, size).pipe(
      expand(page => page.items.length > 0 && page.startRow + page.items.length < page.totalRows
        ? this.getSoftwarePage(model, page.startRow + page.items.length, size)
        : EMPTY),
      reduce((items, page) => items.concat(page.items), [] as Software[])
    );
  }

  getSoftware(id: string): Observable<Software> {
    return this.get('software', { id }).pipe(map((result: any) => {
      this.checkSoftwareResponse(result.response);
      return Software.fromJson(result.response.data[0]);
    }));
  }

  getSoftwarePreview(id: string): Observable<Software> {
    return this.get('software/preview', { id }).pipe(map((result: any) => {
      this.checkSoftwareResponse(result.response);
      return Software.fromJson(result.response.data[0]);
    }));
  }

  createSoftware(software: Software, defaultMetadataType?: string): Observable<Software> {
    let data = new HttpParams()
      .set('label', software.label)
      .set('model', software.model);
    if (defaultMetadataType) {
      data = data.set('createDefaultMetadata', defaultMetadataType);
    }
    software.members.forEach(member => data = data.append('members', member));
    return this.post('software', data).pipe(map((result: any) => {
      this.checkSoftwareResponse(result.response);
      return Software.fromJson(result.response.data[0]);
    }));
  }

  updateSoftware(software: Software): Observable<Software> {
    let data = new HttpParams()
      .set('id', software.id)
      .set('label', software.label)
      .set('model', software.model)
      .set('description', software.serializedDescription());
    if (software.timestamp) {
      data = data.set('timestamp', String(software.timestamp.getTime()));
    }
    software.members.forEach(member => data = data.append('members', member));
    return this.put('software', data).pipe(map((result: any) => {
      this.checkSoftwareResponse(result.response);
      return Software.fromJson(result.response.data[0]);
    }));
  }

  removeSoftware(id: string): Observable<any> {
    return this.delete('software', { id });
  }

  private checkSoftwareResponse(response: any): void {
    if (!response || response.status < 0) {
      throw new Error(response?.errorMessage || 'Software API request failed.');
    }
  }

  getDevice(deviceId: string): Observable<Device> {
    return this.get('device', { id: deviceId }).pipe(map((response: any) => Device.fromJson(response['response']['data'][0])));
  }

  removeDevice(deviceId: string): Observable<Device> {
    return this.delete('device', { id: deviceId }).pipe(map((response: any) => Device.fromJson(response['response']['data'][0])));
  }

  editDevice(device: Device): Observable<Device> {
    let data = new HttpParams()
      .set('id', device.id)
      .set('label', device.label)
      .set('model', device.model)
      .set('timestamp', String(device.timestamp))
      .set('description', device.description());
    if (device.isAudio()) {
        data = data
          .set('audiotimestamp', String(device.audiotimestamp))
          .set('audiodescription', device.audioDescription());
    }
    return this.put('device', data).pipe(map((response: any) => Device.fromJson(response['response']['data'][0])));
  }

  // editPages(pages: string[], holder: PageUpdateHolder, batchId: any = null) {
  //   let data = `pids=${pages}`;
  //   if (batchId) {
  //     data = `${data}&batchId=${batchId}`;
  //   }
  //   if (holder.editType) {
  //     data += `&pageType=${holder.pageType}`;
  //   }
  //   if (holder.editIndex) {
  //     data += `&startIndex=${holder.pageIndex}`;
  //   }
  //   if (holder.useBrackets) {
  //     data += `&useBrackets=${holder.useBrackets}`;
  //   }
  //   if (holder.doubleColumns) {
  //     data += `&doubleColumns=${holder.doubleColumns}`;
  //   }
  //   if (holder.editNumber) {
  //     data += `&sequence=${holder.pageNumberNumbering.id}&prefix=${holder.pageNumberPrefix}&suffix=${holder.pageNumberSuffix}&startNumber=${holder.getPageIndexFrom()}&incrementNumber=${holder.pageNumberIncrement}`;
  //   }
  //   if (holder.applyTo > 1) {
  //     data += `&applyToFirstPage=${holder.applyToFirst}`;
  //   }
  //   if (holder.editPosition) {
  //     data += `&pagePosition=${holder.pagePosition}`;
  //   }
  //   data += `&applyTo=${holder.applyTo}`;
  //   return this.put('object/mods/editorPages', data);
  // }

  // editAudioPages(pages: string[], holder: AudioPagesUpdateHolder, batchId: any = null) {
  //   let data = `pids=${pages}`;
  //   if (batchId) {
  //     data = `${data}&batchId=${batchId}`;
  //   }
  //   if (holder.editIndex) {
  //     data += `&startIndex=${holder.pageIndex}`;
  //   }
  //   if (holder.applyTo > 1) {
  //     data += `&applyToFirstPage=${holder.applyToFirst}`;
  //   }
  //   data += `&applyTo=${holder.applyTo}`;
  //   return this.put('object/mods/editorPages', data);
  // }

  // editBrackets(pages: string[], holder: PageUpdateHolder, useBrackets: boolean, batchId: any = null) {
  //   const action = useBrackets ? 'addBrackets' : 'removeBrackets';
  //   let data = `pids=${pages}`;
  //   if (batchId) {
  //     data = `${data}&batchId=${batchId}`;
  //   }
  //   data += `&applyTo=${holder.applyTo}`;
  //   return this.post('object/mods/' + action, data);
  // }


  editRelations(parentPid: string, pidArray: string[]): Observable<any> {
    const httpOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json'
      })
    };
    const payload = {
      'parent': parentPid,
      'pid': pidArray
    };
    return this.put('object/member', payload, httpOptions);
  }

  editBatchRelations(batchId: string, pidArray: string[]): Observable<any> {
    const httpOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json'
      })
    };
    const payload = {
      'batchId': batchId,
      'pid': pidArray
    };
    return this.put('object/member', payload, httpOptions);
  }

  createDevice(model: string): Observable<Device> {
    const data = `model=${model}`;
    return this.post('device', data).pipe(map((response: any) => Device.fromJson(response['response']['data'][0])));
  }

  setParentForBatch(id: number, parent: string): Observable<Batch> {
    const data = `id=${id}&parentPid=${parent}`;
    return this.put('import/batch', data).pipe(map((response: any) => Batch.fromJson(response['response']['data'][0])));
  }

  ingestBatch(id: number, parent: string): Observable<any> {
    let data = `id=${id}&state=INGESTING`;
    if (parent) {
      data += `&parentPid=${parent}`;
    }
    return this.put('import/batch', data);
  }

  stopBatch(id: number): Observable<any> {
    let data = `id=${id}`;
    return this.post('import/batchStopped', data);
  }

  getMetaCheckUrl(id: number): Observable<any> {
    return this.get('import/batch/metacheckUrl', { id: id });
  }

  deleteBatch(id: number): Observable<any> {
    return this.delete('import/batch?id=' + id);
  }

  deleteBatches(params: any): Observable<any> {
    return this.delete('import/batch', params);
  }

  reloadBatch(id: number, profile: string): Observable<Batch> {
    const data = `id=${id}&profile=${profile}&state=LOADING_FAILED`;
    return this.put('import/batch', data).pipe(map((response: any) => Batch.fromJson(response['response']['data'][0])));
  }

  reExportBatch(id: number): Observable<any> {
    let data = `id=${id}`;
    return this.post('export/reexport', data);
  }

  checkCesnet(token = ''): Observable<any> {
    return this.post('export/cesnet/check', 'ltpCesnetToken=' + encodeURIComponent(token));
  }

  resumeCesnetBatches(token: string): Observable<any> {
    return this.post('export/cesnet/resume', 'ltpCesnetToken=' + encodeURIComponent(token));
  }

  uploadImportFoldersCesnet(paths: string[], confirmed = false, priority = 'medium', nightOnly = false): Observable<any> {
    let data = new HttpParams()
      .set('confirmCesnetUpload', String(confirmed))
      .set('priority', priority)
      .set('nightOnly', String(nightOnly));
    for (const folderPath of paths) data = data.append('folderPath', folderPath);
    return this.post('import/cesnet', data.toString());
  }

  uploadCesnetBatch(sourceBatchId: number, confirmed = false): Observable<any> {
    return this.post('export/cesnet', `sourceBatchId=${sourceBatchId}&confirmCesnetUpload=${confirmed}`);
  }

  resolveConflict(id: number, profile: string, isNew: boolean): Observable<any> {

    // &state=LOADING_CONFLICT&profile=profile.ndk_periodical_kramerius_import&id=86&useNewMetadata=true
    let data = `id=${id}&profile=${profile}&state=LOADING_CONFLICT`;
    if (isNew) {
      data += '&useNewMetadata=true';
    } else {

      data += '&useOriginalMetadata=true';
    }
    return this.put('import/batch', data).pipe(map((response: any) => Batch.fromJson(response['response']['data'][0])));
  }

  createImportBatch(path: string, profile: string, indices: boolean, generatePageType: boolean, nightOnly: boolean, device: string, software: string, priority: string, peroId: string, metakatId: string, pids: string[] = null, ocr: OcrOptions = {}): Observable<any> {
    let data = `folderPath=${path}&profile=${profile}&nightOnly=${nightOnly}&priority=${priority}`;
    if (indices !== null && indices !== undefined) {
      data += `&indices=${indices}`;
    }
    if (generatePageType !== null && generatePageType !== undefined) {
      data += `&generatePageType=${generatePageType}`;
    }
    if (device) {
      data += `&device=${device}`;
    }
    if (software) {
      data += `&software=${software}`;
    }
    data = this.appendOcrOptions(data, ocr, peroId);
    if (metakatId) {
      data += `&metakatEngine=${metakatId}`;
    }
    if (pids?.length) {
      data += `&pids=${pids}`;
    }
    return this.post('import/batch', data);
  }

  reReadFolder(path: string): Observable<any> {
    const data = `folderPath=${path}&_textMatchStyle=exact&isc_dataFormat=json`;
    return this.post('import/batch/unlockFolder', data);
  }

  createImportBatches(paths: string[], profile: string, indices: boolean, generatePageType: boolean, device: string, software: string, peroId: string, metakatId: string, pids: string[] = null, nightOnly: boolean, priority: string, ocr: OcrOptions = {}) {
    let data = `folderPath=[${paths}]&profile=${profile}&nightOnly=${nightOnly}&priority=${priority}`;
    if (indices !== null && indices !== undefined) {
      data += `&indices=${indices}`;
    }
    if (generatePageType !== null && generatePageType !== undefined) {
      data += `&generatePageType=${generatePageType}`;
    }
    if (device) {
      data += `&device=${device}`;
    }
    if (software) {
      data += `&software=${software}`;
    }
    data = this.appendOcrOptions(data, ocr, peroId);
    if (metakatId) {
      data += `&metakatEngine=${metakatId}`;
    }
    if (pids?.length) {
      data += `&pids=${pids}`;
    }
    return this.post('import/batches', data);//.pipe(map(response => Batch.fromJson(response['response']['data'][0])));
  }

  getImportBatchStatusOld(id: number): Observable<any> {
    return this.get('import/batch/item', { batchId: id });
  }

  getImportBatchStatus(id: number): Observable<any> {
    return this.get('import/batch?id=' + id, { batchId: id });
  }

  getImportBatches(params: any): Observable<any> {
    return this.get('import/batch', params)
      // .pipe(map((response: any) => Batch.fromJsonArray(response['response']['data'])));
      .pipe(map((response: any) => response['response']));
  }


  getInfo(): Observable<any> {
    return this.get('info', {})
      .pipe(map((response: any) => response['response']['data'][0]));
  }


  getBatchQueue(): Observable<Batch[]> {
    return this.get('import/processingBatches', {})
      .pipe(map((response: any) => Batch.fromJsonArray(response['response']['data'])));
  }

  getImportBatch(id: number): Observable<any> {
    return this.get('import/batch', { id: id })
      .pipe(map((response: any) => Batch.fromJson(response['response']['data'][0])));
  }

  getWorkflow(params: string): Observable<any> {
    return this.get('workflow' + params);
  }

  getNotifications(group?: NotificationGroup | null, state?: 'READ' | 'UNREAD'): Observable<AppNotification[]> {
    const params = {...(group ? {group} : {}), ...(state ? {state} : {})};
    return this.get('notification', params).pipe(map(result => this.notificationData<AppNotification>(result)));
  }

  getUnreadNotificationCount(): Observable<number> {
    return this.get('notification/unread').pipe(map(result => {
      const count = this.notificationData<number>(result)[0];
      if (!Number.isInteger(count) || count < 0) throw new Error('Invalid notification count');
      return count;
    }));
  }

  markNotificationRead(id: number): Observable<boolean> {
    return this.put('notification/read', new HttpParams().set('id', id)).pipe(map(result => {
      const read = this.notificationData<boolean>(result)[0];
      if (typeof read !== 'boolean') throw new Error('Invalid notification read response');
      return read;
    }));
  }

  markAllNotificationsRead(group?: NotificationGroup | null): Observable<number> {
    const path = 'notification/readAll' + (group ? '?group=' + encodeURIComponent(group) : '');
    return this.put(path, null).pipe(map(result => {
      const count = this.notificationData<number>(result)[0];
      if (!Number.isInteger(count) || count < 0) throw new Error('Invalid notification update count');
      return count;
    }));
  }

  getNotificationPreferences(): Observable<NotificationPreferences> {
    return this.get('notification/preferences').pipe(map(result => this.notificationPreferencesData(result)));
  }

  saveNotificationPreferences(preferences: Pick<NotificationPreferences, 'komentarWf' | 'obecnyChat'>): Observable<NotificationPreferences> {
    const body = new HttpParams().set('komentarWf', preferences.komentarWf).set('obecnyChat', preferences.obecnyChat);
    return this.put('notification/preferences', body).pipe(map(result => this.notificationPreferencesData(result)));
  }

  private notificationPreferencesData(result: any): NotificationPreferences {
    const preferences = this.notificationData<NotificationPreferences>(result)[0];
    if (!preferences || typeof preferences.komentarWf !== 'boolean'
      || typeof preferences.obecnyChat !== 'boolean' || preferences.system !== true) {
      throw new Error('Invalid notification preferences');
    }
    return preferences;
  }

  private notificationData<T>(result: any): T[] {
    const response = result?.response;
    if (response?.status !== 0 || !Array.isArray(response.data)) {
      throw new Error(response?.errorMessage || response?.dataAsError || 'Invalid notification response');
    }
    return response.data;
  }

  getChatMessages(params: {beforeId?: number; afterId?: number; limit?: number} = {}): Observable<WorkflowConversation[]> {
    return this.get('chat', {limit: 10, ...params}).pipe(map(result => this.chatData(result)));
  }

  sendChatMessage(comment: string): Observable<WorkflowConversation> {
    return this.post('chat', new HttpParams().set('comment', comment.trim())).pipe(map(result => {
      const message = this.chatData(result)[0];
      if (!message) throw new Error('Invalid chat response');
      return message;
    }));
  }

  private chatData(result: any): WorkflowConversation[] {
    const messages = this.notificationData<WorkflowConversation>(result);
    if (messages.some(message => !Number.isSafeInteger(message.id) || message.id <= 0
      || message.jobId != null || typeof message.comment !== 'string')) {
      throw new Error('Invalid chat response');
    }
    return messages;
  }

  getWorkflowConversation(jobId: number): Observable<WorkflowConversation[]> {
    return this.get('workflow/collaboration/conversation', {jobId}).pipe(
      map(result => this.workflowConversationData(result)));
  }

  addWorkflowComment(jobId: number, comment: string): Observable<WorkflowConversation> {
    const body = new HttpParams().set('jobId', jobId).set('comment', comment.trim());
    return this.post('workflow/collaboration/conversation', body).pipe(map(result => {
      const message = this.workflowConversationData(result)[0];
      if (!message || message.jobId !== jobId) throw new Error('Invalid workflow conversation response');
      return message;
    }));
  }

  private workflowConversationData(result: any): WorkflowConversation[] {
    const response = result?.response;
    if (response?.status !== 0 || !Array.isArray(response.data)) {
      throw new Error(response?.errorMessage || response?.dataAsError || 'Invalid workflow conversation response');
    }
    return response.data;
  }

  getWorkflowGroups(): Observable<WorkflowGroup[]> {
    return this.get('workflow/collaboration/groups').pipe(map(result => this.workflowGroupData<WorkflowGroup>(result)));
  }

  setWorkflowTaskGroup(task: Task, groupId: number | null): Observable<Task> {
    return this.setWorkflowTaskAssignment(task, 'group', 'groupId', groupId);
  }

  setWorkflowTaskUser(task: Task, userId: number | null): Observable<Task> {
    return this.setWorkflowTaskAssignment(task, 'user', 'userId', userId);
  }

  private setWorkflowTaskAssignment(task: Task, kind: 'group' | 'user',
      field: 'groupId' | 'userId', id: number | null): Observable<Task> {
    let params = new HttpParams().set('taskId', task.id).set('timestamp', task.timestamp);
    if (id !== null) params = params.set(field, id);
    return this.put('workflow/collaboration/tasks/' + kind, params).pipe(map(result => {
      const saved = this.workflowGroupData<Task>(result)[0];
      const savedId = kind === 'group' ? saved?.assigneeGroupId : saved?.assigneeUserId;
      if (!saved || saved.id !== task.id || saved.timestamp == null || (savedId ?? null) !== id) {
        throw new Error('Invalid workflow task assignment response');
      }
      return saved;
    }));
  }

  getUserWorkflowGroups(userId: number): Observable<WorkflowGroup[]> {
    return this.get('workflow/collaboration/groups', {userId}).pipe(
      map(result => this.workflowGroupData<WorkflowGroup>(result)));
  }

  createWorkflowGroup(value: WorkflowGroupInput): Observable<WorkflowGroup[]> {
    return this.post('workflow/collaboration/groups', this.workflowGroupParams(value)).pipe(
      map(result => this.workflowGroupData<WorkflowGroup>(result)));
  }

  updateWorkflowGroup(item: WorkflowGroup, value: WorkflowGroupInput): Observable<WorkflowGroup[]> {
    const body = this.workflowGroupParams(value).set('id', item.id).set('timestamp', item.timestamp);
    return this.put('workflow/collaboration/groups', body).pipe(map(result => this.workflowGroupData<WorkflowGroup>(result)));
  }

  deleteWorkflowGroup(id: number): Observable<WorkflowGroup[]> {
    return this.delete('workflow/collaboration/groups', {id}).pipe(map(result => this.workflowGroupData<WorkflowGroup>(result)));
  }

  getWorkflowGroupMembers(groupId: number): Observable<number[]> {
    return this.get('workflow/collaboration/groups/members', {groupId}).pipe(map(result => this.workflowGroupData<number>(result)));
  }

  addWorkflowGroupMember(groupId: number, userId: number): Observable<number[]> {
    const body = new HttpParams().set('groupId', groupId).set('userId', userId);
    return this.post('workflow/collaboration/groups/members', body).pipe(map(result => this.workflowGroupData<number>(result)));
  }

  removeWorkflowGroupMember(groupId: number, userId: number): Observable<number[]> {
    return this.delete('workflow/collaboration/groups/members', {groupId, userId}).pipe(map(result => this.workflowGroupData<number>(result)));
  }

  private workflowGroupParams(value: WorkflowGroupInput): HttpParams {
    return new HttpParams().set('label', value.label.trim()).set('hint', value.hint || '').set('note', value.note || '');
  }

  private workflowGroupData<T>(result: any): T[] {
    const response = result?.response;
    if (response?.status !== 0 || !Array.isArray(response.data)) {
      throw new Error(response?.errorMessage || response?.dataAsError || 'Invalid workflow groups response');
    }
    return response.data;
  }

  getWorkflowLabels(): Observable<WorkflowLabel[]> {
    return this.get('workflow/collaboration/labels').pipe(
      map(result => this.workflowLabelData(result))
    );
  }

  getWorkflowJobLabels(jobId: number): Observable<WorkflowLabel[]> {
    return this.get('workflow/collaboration/jobs/labels', {jobId}).pipe(
      map(result => this.workflowLabelData(result))
    );
  }

  addWorkflowJobLabel(jobId: number, labelId: number): Observable<WorkflowLabel[]> {
    const body = new HttpParams().set('jobId', jobId).set('labelId', labelId);
    return this.post('workflow/collaboration/jobs/labels', body).pipe(
      map(result => this.workflowLabelData(result))
    );
  }

  removeWorkflowJobLabel(jobId: number, labelId: number): Observable<WorkflowLabel[]> {
    return this.delete('workflow/collaboration/jobs/labels', {jobId, labelId}).pipe(
      map(result => this.workflowLabelData(result))
    );
  }

  createWorkflowLabel(value: WorkflowLabelInput): Observable<WorkflowLabel[]> {
    return this.post('workflow/collaboration/labels', this.workflowLabelParams(value)).pipe(
      map(result => this.workflowLabelData(result))
    );
  }

  updateWorkflowLabel(item: WorkflowLabel, value: WorkflowLabelInput): Observable<WorkflowLabel[]> {
    const body = this.workflowLabelParams(value).set('id', item.id).set('timestamp', item.timestamp);
    return this.put('workflow/collaboration/labels', body).pipe(
      map(result => this.workflowLabelData(result))
    );
  }

  deleteWorkflowLabel(id: number): Observable<WorkflowLabel[]> {
    return this.delete('workflow/collaboration/labels', {id}).pipe(
      map(result => this.workflowLabelData(result))
    );
  }

  private workflowLabelParams(value: WorkflowLabelInput): HttpParams {
    let body = new HttpParams().set('label', value.label.trim()).set('hint', value.hint || '');
    if (value.color) body = body.set('color', value.color);
    return body;
  }

  private workflowLabelData(result: any): WorkflowLabel[] {
    const response = result?.response;
    if (response?.status !== 0 || !Array.isArray(response.data)) {
      throw new Error(response?.errorMessage || response?.dataAsError || 'Invalid workflow labels response');
    }
    return response.data;
  }

  getWorkflowMilestones(id?: number): Observable<WorkflowMilestone[]> {
    return this.get('workflow/collaboration/milestones', id == null ? {} : {id}).pipe(map(result => {
      const items = this.workflowMilestoneData<WorkflowMilestone>(result);
      if (id != null && (items.length !== 1 || items[0].id !== id)) throw new Error('Invalid milestone response');
      return items;
    }));
  }

  createWorkflowMilestone(value: WorkflowMilestoneInput): Observable<WorkflowMilestone[]> {
    return this.post('workflow/collaboration/milestones', this.workflowMilestoneParams(value)).pipe(
      map(result => this.savedWorkflowMilestone(result)));
  }

  updateWorkflowMilestone(item: WorkflowMilestone, value: WorkflowMilestoneInput): Observable<WorkflowMilestone[]> {
    const body = this.workflowMilestoneParams(value).set('id', item.id).set('timestamp', item.timestamp);
    return this.put('workflow/collaboration/milestones', body).pipe(map(result => this.savedWorkflowMilestone(result, item.id)));
  }

  deleteWorkflowMilestone(id: number): Observable<WorkflowMilestone[]> {
    return this.delete('workflow/collaboration/milestones', {id}).pipe(map(result => this.savedWorkflowMilestone(result, id)));
  }

  getWorkflowMilestoneJobs(milestoneId: number): Observable<WorkflowMilestoneJob[]> {
    return this.get('workflow/collaboration/milestones/jobs', {milestoneId}).pipe(
      map(result => this.workflowMilestoneData<WorkflowMilestoneJob>(result)));
  }

  getWorkflowJobMilestone(jobId: number): Observable<WorkflowMilestone[]> {
    return this.get('workflow/collaboration/jobs/milestone', {jobId}).pipe(map(result => {
      const items = this.workflowMilestoneData<WorkflowMilestone>(result);
      if (items.length > 1) throw new Error('Invalid job milestone response');
      return items;
    }));
  }

  getWorkflowJobDetail(id: number): Observable<WorkFlow> {
    return this.get('workflow', {id}).pipe(map(result => {
      const saved = this.workflowMilestoneData<WorkFlow>(result)[0];
      if (!saved || saved.id !== id || saved.timestamp == null) throw new Error('Invalid job response');
      return saved;
    }));
  }

  setWorkflowJobMilestone(job: {id: number; timestamp: number | Date}, milestoneId: number | null): Observable<WorkFlow> {
    const timestamp = job.timestamp instanceof Date ? job.timestamp.getTime() : Number(job.timestamp);
    if (job.timestamp == null || !Number.isFinite(timestamp)) return throwError(() => new Error('Missing job timestamp'));
    const params = new HttpParams().set('jobId', job.id).set('timestamp', timestamp);
    const request = milestoneId === null
      ? this.delete('workflow/collaboration/jobs/milestone', {jobId: job.id, timestamp})
      : this.put('workflow/collaboration/jobs/milestone', params.set('milestoneId', milestoneId));
    return request.pipe(map(result => {
      const saved = this.workflowMilestoneData<WorkFlow>(result)[0];
      if (!saved || saved.id !== job.id || saved.timestamp == null || (saved.milestoneId ?? null) !== milestoneId) {
        throw new Error('Invalid job milestone response');
      }
      return saved;
    }));
  }

  private workflowMilestoneParams(value: WorkflowMilestoneInput): HttpParams {
    return new HttpParams().set('label', value.label.trim()).set('hint', value.hint || '').set('dueDate', value.dueDate || '');
  }

  private savedWorkflowMilestone(result: any, id?: number): WorkflowMilestone[] {
    const items = this.workflowMilestoneData<WorkflowMilestone>(result);
    if (items.length !== 1 || items[0].id == null || items[0].timestamp == null || (id != null && items[0].id !== id)) {
      throw new Error('Invalid saved milestone response');
    }
    return items;
  }

  private workflowMilestoneData<T>(result: any): T[] {
    const response = result?.response;
    if (response?.status !== 0 || !Array.isArray(response.data)) {
      throw new Error(response?.errorMessage || response?.dataAsError || 'Invalid workflow milestone response');
    }
    return response.data;
  }


  getWorkflowProfiles(): Observable<any> {
    return this.get('workflow/profile');
  }

  // getWorkflowSubJobs(id: number): Observable<any> {
  //   return this.get('workflow?parentId=' + id);
  // }

  getWorkflowItem(id: number): Observable<any> {
    return this.get('workflow?id=' + id);
  }

  saveWorkflowItem(w: WorkFlow): Observable<any> {
    // const body = new HttpParams({fromObject: w})
    let httpParams = new HttpParams();
    Object.keys(w).forEach(key => {
      const value = (w as any)[key];
      httpParams = httpParams.set(key, value + '');
    });
    return this.put('workflow', httpParams);
  }

  saveWorkflowItems(data: string): Observable<any> {
    return this.put('workflow/editorJobs', data);
  }

  saveWorkflowTasks(w: any, assigneeUserId?: number | null): Observable<any> {
    const httpOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json'
      })
    };
    const payload = this.workflowTaskEditPayload(w);
    if (assigneeUserId === undefined) return this.put('workflow/editorTasks', payload, httpOptions);
    return from(w.ids as number[]).pipe(
      concatMap(id => this.getWorkflowTask(id).pipe(
        map(result => {
          const task = this.workflowGroupData<Task>(result)[0];
          if (!task || task.id !== id || task.timestamp == null) throw new Error('Invalid workflow task response');
          return task;
        }),
        concatMap(task => this.setWorkflowTaskUser(task, assigneeUserId))
      )),
      toArray(),
      concatMap(() => this.put('workflow/editorTasks', payload, httpOptions))
    );
  }


  createWorkflow(data: string): Observable<any> {
    return this.post('workflow', data);
  }

  updateWorkflow(data: string): Observable<any> {
    return this.put('workflow/mods', data);
  }

  removeWorkflow(id: string): Observable<any> {
    return this.delete('workflow?id=' + id);
  }

  getWorkflowMaterial(id: number): Observable<any> {
    return this.get('workflow/material?jobId=' + id);
  }

  getWorkflowMods(id: number, model: string): Observable<any> {
    return this.get('workflow/mods/plain?jobId=' + id + '&MetaModelRecord=' + model);
  }

  // getAllWorkflowTasks(params: string): Observable<any> {
  //   return this.get('workflow/task' + params);
  // }

  getWorkflowTasks(params: string): Observable<any> {
    return this.get('workflow/task' + params);
  }

  getWorkflowTask(id: number): Observable<any> {
    return this.get('workflow/task?id=' + id);
  }

  saveWorkflowTask(w: any): Observable<any> {
    const httpOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json'
      })
    };
    return this.put('workflow/task', this.workflowTaskEditPayload(w), httpOptions);
  }

  private workflowTaskEditPayload(task: any): any {
    const payload = {...task};
    // Completion is recorded by the server; assignments use the dedicated endpoints.
    for (const field of ['ownerId', 'ownerName', 'assigneeUserId', 'assigneeGroupId', 'groupId']) delete payload[field];
    return payload;
  }

  addWorflowTask(data: string) {
    return this.post('workflow/task', data);
  }

  getWorkflowTaskParameters(id: number): Observable<any> {
    return this.get('workflow/parameter?taskId=' + id);
  }

  getWorkflowTaskMaterial(id: number): Observable<any> {
    return this.get('workflow/material?taskId=' + id);
  }

  saveWorkflowMaterial(w: any): Observable<any> {
    const httpOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json'
      })
    };
    return this.put('workflow/material', w, httpOptions);
  }

  getConversationUsers(): Observable<UserDirectoryEntry[]> {
    return this.get('user/directory').pipe(map(result => this.notificationData<UserDirectoryEntry>(result)));
  }

  getUsers(): Observable<User[]> {
    return this.get('user')
      .pipe(map((response: any) => User.fromJsonArray(response['response']['data'])));
  }

  getUser(): Observable<User> {
    return this.get('user?whoAmI=true')
      .pipe(map((response: any) => User.fromJson(response['response']['data'][0])));
  }

  getUserDetail(id: number): Observable<User> {
    return this.get('user', { userId: id }).pipe(map((response: any) => User.fromJson(response['response']['data'][0])));
  }

  editUser(user: User, forename: string, surname: string): Observable<User> {
    const data = `userId=${user.userId}&forename=${forename}&surname=${surname}&email=${user.email}&organization=${user.organization}`;
    return this.put('user', data).pipe(map((response: any) => User.fromJson(response['response']['data'][0])));
  }

  saveUser(user: User): Observable<User> {
    let data = `userId=${user.userId}&surname=${user.surname}`;
    if (user.password) {
      data = `${data}&password=${user.password}`;
    }
    if (user.forename) {
      data = `${data}&forename=${user.forename}`;
    }
    if (user.email) {
      data = `${data}&email=${user.email}`;
    }
    if (user.organization) {
      data = `${data}&organization=${user.organization}`;
    }

    data = `${data}&changeModelFunction=${user.changeModelFunction}`;
    data = `${data}&unlockObjectFunction=${user.unlockObjectFunction}&lockObjectFunction=${user.lockObjectFunction}`;
    data = `${data}&importToProdFunction=${user.importToProdFunction}&czidloFunction=${user.czidloFunction}`;
    data = `${data}&importToCatalogFunction=${user.importToCatalogFunction}&wfDeleteJobFunction=${user.wfDeleteJobFunction}`
    data = `${data}&changeObjectsOwnerFunction=${user.changeObjectsOwnerFunction}&deviceFunction=${user.deviceFunction}`;
    data = `${data}&changePagesFunction=${user.changePagesFunction}&wfCreateJobFunction=${user.wfCreateJobFunction}`;
    data = `${data}&createUserFunction=${user.createUserFunction}&updateUserFunction=${user.updateUserFunction}`;
    data = `${data}&deleteUserFunction=${user.deleteUserFunction}&solrFunction=${user.solrFunction}`;
    data = `${data}&deleteActionFunction=${user.deleteActionFunction}&allObjectsFunction=${user.allObjectsFunction}`;
    data = `${data}&prepareBatchFunction=${user.prepareBatchFunction}&checkBatchFunction=${user.checkBatchFunction === true}&sysAdminFunction=${user.sysAdminFunction}`;
    return this.put('user', data).pipe(map((response: any) => User.fromJson(response['response']['data'][0])));
  }

  newUser(user: User): Observable<any> {
    let data = `name=${user.name}&surname=${user.surname}`;
    if (user.password) {
      data = `${data}&password=${user.password}`;
    }
    if (user.forename) {
      data = `${data}&forename=${user.forename}`;
    }
    if (user.email) {
      data = `${data}&email=${user.email}`;
    }
    if (user.organization) {
      data = `${data}&organization=${user.organization}`;
    }
    data = `${data}&changeModelFunction=${user.changeModelFunction}`;
    data = `${data}&unlockObjectFunction=${user.unlockObjectFunction}&lockObjectFunction=${user.lockObjectFunction}`;
    data = `${data}&importToProdFunction=${user.importToProdFunction}&czidloFunction=${user.czidloFunction}`;
    data = `${data}&importToCatalogFunction=${user.importToCatalogFunction}&wfDeleteJobFunction=${user.wfDeleteJobFunction}`;
    data = `${data}&changeObjectsOwnerFunction=${user.changeObjectsOwnerFunction}&deviceFunction=${user.deviceFunction}`;
    data = `${data}&changePagesFunction=${user.changePagesFunction}&wfCreateJobFunction=${user.wfCreateJobFunction}`;
    data = `${data}&createUserFunction=${user.createUserFunction}&updateUserFunction=${user.updateUserFunction}`;
    data = `${data}&deleteUserFunction=${user.deleteUserFunction}&solrFunction=${user.solrFunction}`;
    data = `${data}&deleteActionFunction=${user.deleteActionFunction}&allObjectsFunction=${user.allObjectsFunction}`;
    data = `${data}&prepareBatchFunction=${user.prepareBatchFunction}&checkBatchFunction=${user.checkBatchFunction === true}&sysAdminFunction=${user.sysAdminFunction}`;
    return this.post('user', data);
  }

  deleteUser(user: User): Observable<any> {
    let data = `user?userId=${user.userId}`;
    return this.delete(data);
  }

  editUserPassword(user: User, password: string): Observable<any> {
    const data = `userId=${user.userId}&forename=${user.forename}&surname=${user.surname}&email=${user.email}&organization=${user.organization}&password=${password}`;
    return this.put('user', data)
  }

  getThumbUrl(pid: string) {
    return this.getStreamUrl(pid, 'THUMBNAIL');
  }

  getStreamUrl(pid: string, stream: string, batchId: any = null) {
    let url = `${this.getApiUrl()}object/dissemination?pid=${pid}&datastream=${stream}`
    if (batchId) {
      url = `${url}&batchId=${batchId}`;
    }
    return url;
  }

  getStreamProfile(pid: string, batchId: string = null) {
    let url = `object/streamprofile?pid=${pid}`;
    if (batchId != null) {
      url += `&batchId=${batchId}`;
    }
    return this.get(url);
  }

  headStream(pid: string, stream: string) {
    let path = `object/dissemination?pid=${pid}&datastream=${stream}`
    return this.head(path);
  }



  saveMarkSequence(data: any): Observable<any> {
    const options = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json; charset=UTF-8'
      })
    };
    return this.post('object/mods/editorPagesCopyMetadata', data, options);
  }

  getCopyrightMd(pid: string): Observable<any> {
    return this.get('object/technicalMetadataXmlCopyrightMD', {pid}).pipe(map((response: any) => response?.record ?? response));
  }

  saveCopyrightMd(pid: string, xml: string, timestamp: number): Observable<any> {
    const data = new HttpParams().set('pid', pid).set('xmlData', xml).set('timestamp', timestamp);
    return this.put('object/technicalCopyrightMD', data).pipe(map((response: any) => response.response ?? response));
  }

  deleteCopyrightMd(pid: string, timestamp: number): Observable<any> {
    return this.delete('object/technicalCopyrightMD', {pid, timestamp}).pipe(map((response: any) => response.response ?? response));
  }

  getPremis(pid: string, batchId: any = null): Observable<any> {
    const params: any = { pid: pid };
    if (batchId !== null && batchId !== undefined) {
      params.batchId = batchId;
    }
    return this.get('object/technicalMetadataXmlPremis', params).pipe(
      map((response: any) => response?.record ?? response)
    );
  }

  regeneratePremis(pids: string[], batchId: string = null): Observable<any> {
    let data = new HttpParams();
    pids.forEach(pid => data = data.append('pid', pid));
    if (batchId) {
      data = data.set('batchId', batchId);
    }
    return this.post('object/technicalMetadataXmlPremisGenerate', data);
  }

  savePremis(pid: string, xml: string, timestamp: number, ignoreValidation: boolean, batchId: any = null): Observable<any> {
    let data = new HttpParams()
      .set('pid', pid)
      .set('ignoreValidation', ignoreValidation)
      .set('xmlData', xml)
      .set('timestamp', timestamp);
    if (batchId !== null && batchId !== undefined) {
      data = data.set('batchId', batchId);
    }
    // return this.put('object/mods/custom', data).pipe(map(response => Mods.fromJson(response['response']['data'][0])));
    return this.put('object/technicalPremis', data).pipe(map((response: any) => response['response']));
  }


  validate(pid: string, batchId: string): Observable<any> {
    let data = `pid=${pid}`
    if (batchId) {
      data = `${data}&batchId=${batchId}`;
    }
    return this.post('object/mods/validate', data);
  }

  getKrameriusMods(pid: string, instance: string): Observable<any> {
    const params: any = { pid, instance };
    return this.get('kramerius/viewMods', params);
  }

  saveKrameriusMods(pid: string, instance: string, xml: string, timestamp: number): Observable<any> {
    const data = new HttpParams()
      .set('pid', pid)
      .set('instance', instance)
      .set('xmlData', xml)
      .set('timestamp', timestamp);
    return this.post('kramerius/updateMods', data);
  }



  editKrameriusModsXml(pid: string, xml: string, timestamp: number, standard: string, ignoreValidation: boolean, batchId: any = null, catalogId: string = null): Observable<any> {
    let data = new HttpParams()
      .set('pid', pid)
      .set('ignoreValidation', ignoreValidation)
      .set('xmlData', xml)
      .set('timestamp', timestamp);
    if (standard) {
      data = data.set('standard', standard);
    }
    if (batchId) {
      data = data.set('batchId', batchId);
    }
    if (catalogId) {
      data = data.set('catalogId', catalogId);
    }
    return this.put('kramerius/updateMods', data).pipe(map((response: any) => response['response']));
  }


  saveKrameriusJSON(pid: string, instance: string, json: string, timestamp: number): Observable<any> {
    let data = `pid=${pid}&instance=${instance}&jsonData=${json}&timestamp=${timestamp}`;
    return this.post('kramerius/updateMods', data);
  }

  getKrameriusImageUrl(pid: string, instance: string) {
    let url = `${this.getApiUrl()}kramerius/viewImage?pid=${pid}&instance=${instance}`;
    return url;
  }

  getKrameriusImage(pid: string, instance: string) {
    let url = `kramerius/viewImage?pid=${pid}&instance=${instance}`;
    return this.get(url);
  }

  getKrameriusInstances() {
    let url = `export/kramerius4`;
    return this.get(url);
  }

  getValidExports(model: string): Observable<any> {
    let url = `export/validExports?model=${model}`;
    return this.get(url);
  }

  importToProArc(pid: string, instance: string): Observable<any> {
    let data = `pid=${pid}&instance=${instance}`;
    return this.post('kramerius/importToProArc', data);
  }

  importToKramerius(pid: string, instance: string, importInstance: string): Observable<any> {
    let data = `pid=${pid}&instance=${instance}&importInstance=${importInstance}`;
    return this.post('kramerius/importToKramerius', data);
  }

  indexer(): Observable<any> {
    return this.post('indexer', null);
  }

  backfillLogMetadata(): Observable<any> {
    return this.post('indexer/logging/metadata', null);
  }

  indexParents(): Observable<any> {
    return this.post('indexer/parents', null);
  }

  updateNdkPage(): Observable<any> {
    return this.post('object/updateNdkPage/pageType', null);
  }



  getValuemap(): Observable<any> {
    let url = `valuemap`;
    return this.get(url);
  }

  getConfig(): Observable<any> {
    return this.get('info/file?type=config');
  }

  getUserSettings(): Observable<any> {
    return this.get('user/userSetting');
  }

  saveUserSettings(userSetting: any) {
    //let data = `userSetting=${JSON.stringify(userSetting)}`;
    let data = `userSetting=${JSON.stringify(userSetting)}`;
    return this.post('user/userSetting', data);

  }

  validateObject(pid: string): Observable<any> {
    let data = `pid=${pid}`;
    return this.post('object/validate', data);
  }

  changeOwner(oldOwner: string, newOwner: string) {
    let data = `oldOwner=${oldOwner}&newOwner=${newOwner}`;
    return this.post('object/changeOwner', data);

  }

  addReference(pid: string, structured: boolean, reference: string) {
    let data = `pid=${pid}&structured=${structured}&reference=${reference}`;
    return this.post('object/mods/addRefenrence', data);
  }

  editPages(pages: string[], holder: PageUpdateHolder, batchId: any = null, numberFromValid: boolean, getPageIndexFrom: number) {
    let data = `pids=${pages}`;
    if (batchId) {
      data = `${data}&batchId=${batchId}`;
    }
    if (holder.pageType) {
      data += `&pageType=${holder.pageType}`;
    }
    if (holder.pageIndex !== null) {
      data += `&startIndex=${holder.pageIndex}`;
    }
    if (holder.useBrackets) {
      data += `&useBrackets=${holder.useBrackets}`;
    }
    if (holder.repreSelect != null) {
      data += `&isReprePage=${holder.repreSelect}`;
    }
    if (holder.doubleColumns) {
      data += `&doubleColumns=${holder.doubleColumns}`;
    }
    if (numberFromValid) {
      data += `&sequence=${holder.pageNumberNumbering}&prefix=${holder.pageNumberPrefix}&suffix=${holder.pageNumberSuffix}&startNumber=${getPageIndexFrom}&incrementNumber=${holder.pageNumberIncrement}`;
    }
    if (holder.applyTo > 1) {
      data += `&applyToFirstPage=${holder.applyToFirst}`;
    }
    if (holder.pagePosition) {
      data += `&pagePosition=${holder.pagePosition}`;
    }
    data += `&applyTo=${holder.applyTo}`;
    return this.put('object/mods/editorPages', data);
  }

  editAudioPages(pages: string[], holder: AudioPagesUpdateHolder, batchId: any = null) {
    let data = `pids=${pages}`;
    if (batchId) {
      data = `${data}&batchId=${batchId}`;
    }
    if (holder.editIndex) {
      data += `&startIndex=${holder.pageIndex}`;
    }
    if (holder.applyTo > 1) {
      data += `&applyToFirstPage=${holder.applyToFirst}`;
    }
    data += `&applyTo=${holder.applyTo}`;
    return this.put('object/mods/editorPages', data);
  }

  editBrackets(pages: string[], holder: PageUpdateHolder, useBrackets: boolean, batchId: any = null) {
    const action = useBrackets ? 'addBrackets' : 'removeBrackets';
    let data = `pids=${pages}`;
    if (batchId) {
      data = `${data}&batchId=${batchId}`;
    }
    data += `&applyTo=${holder.applyTo}`;
    return this.post('object/mods/' + action, data);
  }

  addAuthority(pid: string, mods: string) {
    let data = `pid=${pid}&jsonData=${mods}&timestamp=-1`;
    return this.put('object/mods/addAuthority', data);

  }

  editorObjects(pids: string[], signaturaValue: string, partNumberValue: number, siglaValue: string,
                dateIssuedValue: string, titleValue: string, subTitleValue: string,
                partNameValue: string, noteValue: string, publisherValue: string,
                placeValue: string): Observable<any> {
    let data = new HttpParams();
    pids.forEach(pid => {
      data = data.append('pid', pid);
    });
    const values = {
      signatura: signaturaValue,
      partNumber: partNumberValue,
      sigla: siglaValue,
      dateIssued: dateIssuedValue,
      title: titleValue,
      subTitle: subTitleValue,
      partName: partNameValue,
      note: noteValue,
      publisher: publisherValue,
      place: placeValue
    };
    Object.entries(values).forEach(([name, value]) => {
      if (value !== null && value !== undefined && value !== '') {
        data = data.set(name, value);
      }
    });
    return this.put('object/mods/editorObjects', data.toString());
  }
}
