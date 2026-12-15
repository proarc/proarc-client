import { NotificationService } from '../../services/notification.service';
import { Component, signal } from '@angular/core';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { IsActiveMatchOptions, Router, RouterModule } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
// import { NewObjectDialogComponent, NewObjectData } from 'src/app/dialogs/new-object-dialog/new-object-dialog.component';
// import { AboutDialogComponent } from 'src/app/dialogs/about-dialog/about-dialog.component';
// import { NewMetadataDialogComponent } from 'src/app/dialogs/new-metadata-dialog/new-metadata-dialog.component';
import { finalize, Observable, Subscription } from 'rxjs';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../services/auth.service';
import { Configuration } from '../../shared/configuration';
import { UserSettings, UserSettingsService } from '../../shared/user-settings';
import { AboutDialogComponent } from '../../dialogs/about-dialog/about-dialog.component';
import { NewObjectData, NewObjectDialogComponent } from '../../dialogs/new-object-dialog/new-object-dialog.component';
import { NewMetadataDialogComponent } from '../../dialogs/new-metadata-dialog/new-metadata-dialog.component';
import { SimpleDialogComponent } from '../../dialogs/simple-dialog/simple-dialog.component';
import { DocumentItem } from '../../model/documentItem.model';
import { SimpleDialogData } from '../../dialogs/simple-dialog/simple-dialog';
import { ApiService } from '../../services/api.service';
import { UIService } from '../../services/ui.service';
import { DeleteMultipleDialogComponent } from '../../dialogs/delete-multiple-dialog/delete-multiple-dialog.component';

@Component({
  standalone: true,
  imports: [CommonModule, TranslateModule, FormsModule, RouterModule,
    MatIconModule, MatButtonModule, MatToolbarModule, MatMenuModule, MatTooltipModule
  ],
  selector: 'app-navbar',
  templateUrl: './navbar.component.html',
  styleUrls: ['./navbar.component.scss']
})
export class NavbarComponent {
  languages = ['cs', 'en', 'cs-en'];
  sub: Subscription;
  state = signal<string>('');
  cesnetCheckPending = false;

  constructor(public translator: TranslateService,
    public notifications: NotificationService,
    public auth: AuthService,
    public config: Configuration,
    private dialog: MatDialog,
    private settings: UserSettings,
    private settingsService: UserSettingsService,
    private api: ApiService,
    private ui: UIService,
    private router: Router) { }

  get isAkubra(): boolean {
    return this.config.info?.storage === 'Akubra';
  }

  ngOnDestroy() {
    if (this.sub) {
      this.sub.unsubscribe();
      this.sub = null;
    }
  }


  onLanguageChanged(lang: string) {
    // localStorage.setItem('lang', lang);
    this.settings.lang = lang;
    this.settingsService.save();
    this.translator.use(lang);
  }

  logout() {
    this.auth.logout();
  }

  onCreateNewObject() {
    const data: NewObjectData = {
      models: this.config.models,
      model: this.settings.searchModel,
      customPid: false,
      fromNavbar: true
    }
    const dialogRef = this.dialog.open(NewObjectDialogComponent, {
      id: 'NewObjectDialogComponent',
      data: data,
      width: '680px',
      panelClass: ['app-dialog-new-object', 'app-form-view-' + this.settings.appearance]
    });
    dialogRef.afterClosed().subscribe(result => {
      if (result && result['pid']) {
        if (result.isMultiple) {
          const pid = result['pid'];
          this.router.navigate(['/repository', pid]);
        } else {
          this.showMetadataDialog(result.data[0]);
        }
      }
    });
  }

  showMetadataDialog(data: any) {
    const dialogRef = this.dialog.open(NewMetadataDialogComponent, {
      id: 'NewMetadataDialogComponent',
      disableClose: true,
      height: '90%',
      width: '680px',
      data: data,
      panelClass: ['app-new-metadata-dialog', 'app-form-view-' + this.settings.appearance]
    });
    dialogRef.afterClosed().subscribe(res => {
      if (res?.item) {
        const pid = res.item['pid'];
        const p: IsActiveMatchOptions = {
          matrixParams: 'subset',
          queryParams: 'ignored',
          paths: 'subset',
          fragment: 'ignored'
        };
        if (res.gotoEdit) {
          this.router.navigate(['/repository', pid]);
        }
      } else {

      }
    });
  }

  showAboutDialog() {
    this.dialog.open(AboutDialogComponent, { width: '960px', maxWidth: '95vw' });
  }

  reindex() {
    const data: SimpleDialogData = {
      title: String(this.translator.instant('Index Proarc')),
      message: String(this.translator.instant('Opravdu chcete spustit index?')),
      alertClass: 'app-message',
      btn1: {
        label: 'Ano',
        value: 'yes',
        color: 'warn'
      },
      btn2: {
        label: 'Ne',
        value: 'no',
        color: 'default'
      }
    };
    const dialogRef = this.dialog.open(SimpleDialogComponent, {
      id: 'SimpleDialogComponent',
      data: data,
      panelClass: ['app-dialog-simple', 'app-form-view-' + this.settings.appearance]
    });
    dialogRef.afterClosed().subscribe(result => {
      if (result === 'yes') {
        this.runIndex(
          this.api.indexer(),
          'objects',
          'internalProfile.indexObjectsToSolr'
        );
      }
    });
  }

  indexParents() {
    const data: SimpleDialogData = {
      title: String(this.translator.instant('Index nadřazených objektů')),
      message: String(this.translator.instant('Opravdu chcete spustit indexace do SOLR nadřazených objektů?')),
      alertClass: 'app-message',
      btn1: {
        label: 'Ano',
        value: 'yes',
        color: 'warn'
      },
      btn2: {
        label: 'Ne',
        value: 'no',
        color: 'default'
      }
    };
    const dialogRef = this.dialog.open(SimpleDialogComponent, {
      id: 'SimpleDialogComponent',
      data: data,
      panelClass: ['app-dialog-simple', 'app-form-view-' + this.settings.appearance]
    });
    dialogRef.afterClosed().subscribe(result => {
      if (result === 'yes') {
        this.runIndex(
          this.api.indexParents(),
          'parents',
          'internalProfile.indexObjectsToSolr'
        );
      }
    });
  }

  private runIndex(request: Observable<any>, type: 'objects' | 'parents', profile: string): void {
    const translationPrefix = `navbar.indexing.${type}`;
    const data: SimpleDialogData = {
      title: this.translator.instant(`${translationPrefix}.runningTitle`),
      message: this.translator.instant(`${translationPrefix}.runningMessage`),
      alertClass: 'app-info',
      progress: true,
      btn1: {
        label: this.translator.instant('navbar.indexing.goToProcessManagement'),
        value: 'processManagement',
        color: 'primary'
      },
      btn2: {
        label: this.translator.instant('button.close'),
        value: 'close',
        color: 'default'
      }
    };

    const progressDialog = this.dialog.open(SimpleDialogComponent, {
      id: 'SimpleDialogComponent',
      data,
      panelClass: ['app-dialog-simple', 'app-form-view-' + this.settings.appearance]
    });
    progressDialog.afterClosed().subscribe(result => {
      if (result === 'processManagement') {
        this.router.navigate(['/process-management'], {
          queryParams: { state: 'ALL', profile }
        });
      }
    });

    this.state.update(() => 'loading');
    request.subscribe((response: any) => {
      progressDialog.close();
      if (response.response.errors) {
        this.state.update(() => 'error');
        this.ui.showErrorDialogFromObject(response.response.errors);
      } else {
        this.state.update(() => 'success');
        this.ui.showInfoSnackBar(this.translator.instant(`${translationPrefix}.finished`));
      }
    });
  }

  deleteMultiple() {

    const dialogRef = this.dialog.open(DeleteMultipleDialogComponent, {
      id: 'DeleteMultipleDialogComponent',
    });
    dialogRef.afterClosed().subscribe(dresult => {
      console.log(dresult)

      if (dresult) {


      const checkboxes = [{
        label: String(this.translator.instant('dialog.removeObject.checkbox')),
        checked: false
      },{
        label: String(this.translator.instant('desc.nightOnly')),
        checked: false
      }];

        const data: SimpleDialogData = {
      title: String(this.translator.instant('Smazat')),
      message: String(this.translator.instant('Opravdu smazat všechny objekty?')),
      alertClass: 'app-message',
      btn1: {
        label: 'Ano',
        value: 'yes',
        color: 'warn'
      },
      btn2: {
        label: 'Ne',
        value: 'no',
        color: 'default'
      }
    };

      data.checkboxes = checkboxes;

    const dialogRef = this.dialog.open(SimpleDialogComponent, {
      id: 'SimpleDialogComponent',
      data: data,
      panelClass: ['app-dialog-simple', 'app-form-view-' + this.settings.appearance]
    });
    dialogRef.afterClosed().subscribe(result => {
      if (result === 'yes') {
        this.state.update(() => 'loading');
        this.api.deleteObjects(dresult.pids, checkboxes[0].checked, checkboxes[1].checked, null, dresult.hierarchy).subscribe((response: any) => {
          if (response.response.errors) {
            this.state.update(() => 'error');
            this.ui.showErrorDialogFromObject(response.response.errors);
          } else {
            this.state.update(() => 'success');

            const msg = checkboxes[1].checked ? 'dialog.export.alert.done_nightOnly' : 'Hromadné mazání spusteno';
            this.ui.showInfoSnackBar(this.translator.instant(msg))
          }
        });
      }
    });

      }
    });

  }

  purgeObjects() {
    const data: SimpleDialogData = {
      title: String(this.translator.instant('Smazat vše, co má příznak smazáno')),
      message: String(this.translator.instant('Opravdu smazat vše, co má příznak smazáno?')),
      alertClass: 'app-message',
      btn1: {
        label: 'Ano',
        value: 'yes',
        color: 'warn'
      },
      btn2: {
        label: 'Ne',
        value: 'no',
        color: 'default'
      }
    };
    const dialogRef = this.dialog.open(SimpleDialogComponent, {
      id: 'SimpleDialogComponent',
      data: data,
      panelClass: ['app-dialog-simple', 'app-form-view-' + this.settings.appearance]
    });
    dialogRef.afterClosed().subscribe(result => {
      if (result === 'yes') {
        this.state.update(() => 'loading');
        this.api.purgeObjects().subscribe((response: any) => {
          if (response.response.errors) {
            this.state.update(() => 'error');
            this.ui.showErrorDialogFromObject(response.response.errors);
          } else {
            this.state.update(() => 'success');
            this.ui.showInfoSnackBar(this.translator.instant('purge objects spusten'))
          }
        });
      }
    });
  }

  updateNdkPage() {
    const data: SimpleDialogData = {
      title: String(this.translator.instant('Opravit typ stran')),
      message: String(this.translator.instant('Opravdu chcete opravit typ stran?')),
      alertClass: 'app-message',
      btn1: {
        label: 'Ano',
        value: 'yes',
        color: 'warn'
      },
      btn2: {
        label: 'Ne',
        value: 'no',
        color: 'default'
      }
    };
    const dialogRef = this.dialog.open(SimpleDialogComponent, {
      id: 'SimpleDialogComponent',
      data: data,
      panelClass: ['app-dialog-simple', 'app-form-view-' + this.settings.appearance]
    });
    dialogRef.afterClosed().subscribe(result => {
      if (result === 'yes') {
        this.state.update(() => 'loading');
        this.api.updateNdkPage().subscribe((response: any) => {
          if (response.response.errors) {
            this.state.update(() => 'error');
            this.ui.showErrorDialogFromObject(response.response.errors);
          } else {
            this.state.update(() => 'success');
            this.ui.showInfoSnackBar(this.translator.instant('index Proarc spusten'))
          }
        });
      }
    });
  }

  canCheckCesnet(): boolean {
    return this.isAkubra && !!this.auth.user?.allObjectsFunction;
  }

  checkCesnet(): void {
    if (!this.canCheckCesnet() || this.cesnetCheckPending || this.state() === 'loading') return;
    this.cesnetCheckPending = true;
    const data: SimpleDialogData = {
      title: this.translator.instant('cesnetCheck.title'),
      message: this.translator.instant('cesnetCheck.message'),
      textInput: { label: this.translator.instant('desc.ltpToken'), value: '', type: 'password' },
      btn1: { label: this.translator.instant('cesnetCheck.title'), value: 'check', color: 'primary' },
      btn2: { label: this.translator.instant('button.cancel'), value: 'cancel', color: 'default' }
    };
    this.dialog.open(SimpleDialogComponent, {
      data, width: '600px', panelClass: ['app-dialog-simple', 'app-form-view-' + this.settings.appearance]
    }).afterClosed().subscribe(result => {
      const token = data.textInput.value.trim();
      data.textInput.value = '';
      if (result !== 'check' || !this.canCheckCesnet()) {
        this.cesnetCheckPending = false;
        return;
      }
      this.state.set('loading');
      this.ui.showInfoSnackBar(this.translator.instant('cesnetCheck.running'));
      this.api.checkCesnet(token).pipe(finalize(() => this.cesnetCheckPending = false)).subscribe({
        next: (response: any) => {
          if (response.response?.status !== 0) {
            this.state.set('error');
            this.ui.showErrorDialogFromObject(response.response?.errors || response);
            return;
          }
          this.state.set('success');
          const result = response.response.data?.[0];
          if (typeof result === 'number') {
            this.ui.showInfoSnackBar(this.translator.instant('cesnetCheck.finished', { count: result }));
          } else {
            this.ui.showInfoSnackBar(result?.exportId != null
              ? this.translator.instant('cesnetCheck.scheduledProcess', { id: result.exportId })
              : this.translator.instant('cesnetCheck.scheduled'));
          }
        },
        error: () => {
          this.state.set('error');
          this.ui.showInfoSnackBar(this.translator.instant('cesnetCheck.failed'));
        }
      });
    });
  }

  backfillLogMetadata(): void {
    const data: SimpleDialogData = {
      title: this.translator.instant('loggingMetadataBackfill.title'),
      message: this.translator.instant('loggingMetadataBackfill.confirm'),
      alertClass: 'app-info',
      btn1: { label: this.translator.instant('button.yes'), value: 'yes', color: 'primary' },
      btn2: { label: this.translator.instant('button.no'), value: 'no', color: 'default' }
    };
    this.dialog.open(SimpleDialogComponent, {
      id: 'SimpleDialogComponent',
      data, panelClass: ['app-dialog-simple', 'app-form-view-' + this.settings.appearance]
    }).afterClosed().subscribe(result => {
      if (result !== 'yes') return;
      this.state.set('loading');
      this.api.backfillLogMetadata().subscribe({
        next: (response: any) => {
          if (response.response?.status !== 0) {
            this.state.set('error');
            this.ui.showErrorDialogFromObject(response.response?.errors || response);
            return;
          }
          this.state.set('success');
          this.ui.showInfoSnackBar(this.translator.instant('loggingMetadataBackfill.scheduled'));
          this.router.navigate(['/process-management'], {
            queryParams: { state: 'ALL', profile: 'internalProfile.backfillLogMetadata' }
          });
        },
        error: () => {
          this.state.set('error');
          this.ui.showInfoSnackBar(this.translator.instant('loggingMetadataBackfill.failed'));
        }
      });
    });
  }

  upgradeMods38() {
    const data: SimpleDialogData = {
      title: this.translator.instant('navbar.mods38Upgrade.title'),
      message: this.translator.instant('navbar.mods38Upgrade.message'),
      alertClass: 'app-message',
      btn1: {
        label: this.translator.instant('button.yes'),
        value: 'yes',
        color: 'warn'
      },
      btn2: {
        label: this.translator.instant('button.no'),
        value: 'no',
        color: 'default'
      }
    };
    const dialogRef = this.dialog.open(SimpleDialogComponent, {
      id: 'SimpleDialogComponent',
      data,
      panelClass: ['app-dialog-simple', 'app-form-view-' + this.settings.appearance]
    });
    dialogRef.afterClosed().subscribe(result => {
      if (result !== 'yes') {
        return;
      }

      this.state.update(() => 'loading');
      this.api.upgradeMods38().subscribe((response: any) => {
        if (response.response.errors) {
          this.state.update(() => 'error');
          this.ui.showErrorDialogFromObject(response.response.errors);
          return;
        }

        this.state.update(() => 'success');
        this.ui.showInfoSnackBar(this.translator.instant('navbar.mods38Upgrade.scheduled'));
        this.router.navigate(['/process-management'], {
          queryParams: { state: 'ALL', profile: 'internalProfile.upgradeMods38' }
        });
      });
    });
  }

}
