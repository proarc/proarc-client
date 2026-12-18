import { Component, Inject, OnInit, ViewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Highlight } from 'ngx-highlightjs';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDialogRef, MatDialog, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { SimpleDialogData } from '../simple-dialog/simple-dialog';
import { SimpleDialogComponent } from '../simple-dialog/simple-dialog.component';
import { ILayoutPanel } from '../layout-admin/layout-admin.component';

import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { CdkDrag, CdkDragHandle } from '@angular/cdk/drag-drop';
import { Metadata } from '../../model/metadata.model';
import { ApiService } from '../../services/api.service';
import { LayoutService } from '../../services/layout-service';
import { TemplateService } from '../../services/template.service';
import { UIService } from '../../services/ui.service';
import { EditorPageComponent } from "../../editors/editor-page/editor-page.component";
import { EditorAudioPageComponent } from "../../editors/editor-audioPage/editor-audioPage.component";
import { EditorMetadataComponent } from "../../editors/editor-metadata/editor-metadata.component";
import { UserSettings } from '../../shared/user-settings';

@Component({
  imports: [TranslateModule, NgTemplateOutlet, Highlight, MatTooltipModule, MatDialogModule, CdkDrag, CdkDragHandle, MatIconModule, MatButtonModule, EditorPageComponent, EditorAudioPageComponent, EditorMetadataComponent],
  selector: 'app-new-metadata-dialog',
  templateUrl: './new-metadata-dialog.component.html',
  styleUrls: ['./new-metadata-dialog.component.scss']
})
export class NewMetadataDialogComponent implements OnInit {

  public inited = true;
  state = 'none';
  metadata: Metadata;
  @ViewChild(EditorMetadataComponent) metadataEditor: EditorMetadataComponent;
  editorType: 'metadata' | 'mods' = 'metadata';
  modsXml = '';
  displayXml = '';
  xmlEditing = false;
  syncingXml = false;

  get canSwitchEditor(): boolean {
    return this.data.isWorkFlowMaterial && !this.isPage() && !this.isAudioPage();
  }

  changeEditorType(type: 'metadata' | 'mods') {
    if (!this.canSwitchEditor || !this.metadata || this.syncingXml || type === this.editorType) {
      return;
    }
    if (type === 'mods') {
      this.metadata = this.metadataEditor?.metadata || this.metadata;
      this.modsXml = this.metadata.toMods();
      this.displayXml = this.modsXml;
      this.xmlEditing = false;
      this.editorType = type;
    } else {
      this.readModsXml(() => this.editorType = type);
    }
  }

  editXml() {
    if (this.editorType === 'mods' && !this.syncingXml) {
      this.xmlEditing = true;
    }
  }

  cancelXmlEditing() {
    if (this.syncingXml) {
      return;
    }
    this.modsXml = this.displayXml;
    this.xmlEditing = false;
  }

  xmlChanged(event: Event) {
    if (this.xmlEditing && !this.syncingXml) {
      this.modsXml = (event.target as HTMLElement).innerText;
    }
  }

  private readModsXml(onSuccess: () => void) {
    const document = new DOMParser().parseFromString(this.modsXml, 'application/xml');
    const root = document.documentElement;
    if (document.getElementsByTagName('parsererror').length ||
        !['mods', 'modsCollection'].includes(root.localName) ||
        (root.localName === 'modsCollection' &&
          !Array.from(root.children).some(child => child.localName === 'mods'))) {
      this.ui.showErrorSnackBar(this.translator.instant('dialog.newMetadata.invalidXml'));
      return;
    }
    const standard = document.getElementsByTagNameNS('*', 'descriptionStandard')[0]?.textContent?.trim() === 'aacr' ? 'aacr' : 'rda';
    this.syncingXml = true;
    this.tmpl.getTemplate(standard, this.data.model).subscribe({
      next: template => {
        try {
          this.metadata = new Metadata(this.data.pid, this.data.model, this.modsXml,
            this.data.timestamp, standard, template, this.userSettings);
        } catch {
          this.syncingXml = false;
          this.ui.showErrorSnackBar(this.translator.instant('dialog.newMetadata.invalidXml'));
          return;
        }
        this.syncingXml = false;
        onSuccess();
      },
      error: () => {
        this.syncingXml = false;
        this.ui.showErrorSnackBar(this.translator.instant('dialog.newMetadata.xmlTemplateError'));
      }
    });
  }

  title: string;

  editorParams: any;
  validating = false;
  panel: ILayoutPanel = {
    id: 'new',
    visible: true,
    size: 0,
    type: 'a',
    isDirty: false,
    canEdit: true
  };

  formHighlighting: boolean;

  constructor(
    private router: Router,
    public dialogRef: MatDialogRef<NewMetadataDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: any,
    private ui: UIService,
    private userSettings: UserSettings,
    private api: ApiService,
    private dialog: MatDialog,
    private tmpl: TemplateService,
    private layout: LayoutService,
    private translator: TranslateService) { }

  ngOnInit(): void {
    // setTimeout(() => {
    // }, 100);
      this.load();
    this.title = this.data.title ? this.data.title : 'dialog.newMetadata.title';
    this.formHighlighting = this.userSettings.formHighlighting;
  }

  load() {
    let standard: string;
    let xml: string = this.data.content;
    let model: string;

    standard = Metadata.resolveStandardFromXml(this.data.content);

    this.tmpl.getTemplate(standard, this.data.model).subscribe((tmpl: any) => {
      this.metadata = new Metadata(this.data.pid, this.data.model, xml, this.data.timestamp, standard, tmpl, this.userSettings);
      if (this.canSwitchEditor && this.data.editorType === 'mods') {
        this.modsXml = xml;
        this.displayXml = xml;
        this.editorType = 'mods';
      }
      // setTimeout(() => {
      // this.metadata.expandRequired();
      // }, 100);
    });
  }



  public isPage(): boolean {
    return this.data.model === 'model:page' || this.data.model === 'model:ndkpage' || this.data.model === 'model:oldprintpage';
  }

  public isAudioPage(): boolean {
    return this.data.model == 'model:ndkaudiopage';
  }

  // public isVolume(): boolean {
  //   return this.model === 'model:ndkperiodicalvolume';
  // }

  // public isIssue(): boolean {
  //   return this.model === 'model:ndkperiodicalissue';
  // }

  public isChronicle(): boolean {
    return this.data.model === 'model:chroniclevolume' || this.data.model === 'model:chronicletitle' || this.data.model === 'model:chroniclesupplement';
  }

  public isBdm(): boolean {
    return this.data.model === 'model:bdmarticle';
  }

  savePage() {
    let data = `model=${this.data.model}`;
    data = `${data}&pid=${this.data.pid}`;
    data = `${data}&xml=${encodeURIComponent(this.metadata.toMods())}`;
    if (this.data.parent) {
      data = `${data}&parent=${this.data.parent}`;
    }
    this.api.createObject(data).subscribe((response: any) => {
      if (response['response'].errors) {
        console.log('error', response['response'].errors);
        this.ui.showErrorDialogFromObject(response['response'].errors);
        this.state = 'error';
        return;
      }
      // this.layout.selectedParentItem.notSaved = false;
      this.state = 'success';
      this.metadata.resetChanges();
      this.dialogRef.close(response['response']['data'][0]);
    });
  }

  onClose() {
    const data: SimpleDialogData = {
      title: this.translator.instant('dialog.newMetadata.onClose.title'),
      message: this.translator.instant('dialog.newMetadata.onClose.alert'),
      alertClass: 'app-warn',
      btn1: {
        label: this.translator.instant('button.yes'),
        value: 'true',
        color: 'warn'
      },
      btn2: {
        label: this.translator.instant('button.no'),
        value: 'false',
        color: 'default'
      },
    };
    const d = this.dialog.open(SimpleDialogComponent, { 
      id: 'SimpleDialogComponent',
      data: data,
      panelClass: ['app-dialog-simple', 'app-form-view-' + this.userSettings.appearance]
    });
    d.afterClosed().subscribe(result => {
      if (result === 'true') {
        this.state = 'success';
        // this.editor.init(this.editorParams);
        this.layout.clearPanelEditing();
        this.dialogRef.close(null);
      }
    });

  }

  saveJob(gotoEdit: boolean) {
    if (this.data.isWorkFlowMaterial) {
        this.dialogRef.close({ mods: this.editorType === 'mods' ? this.modsXml : this.metadata.toMods() });
    } else {
      let data = `jobId=${this.data.jobId}&timestamp=${this.data.timestamp}&MetaModelRecord=${this.data.model}`;
      data = `${data}&xmlData=${encodeURIComponent(this.metadata.toMods())}`;
      this.api.updateWorkflow(data).subscribe((response: any) => {
        if (response['response'].errors) {
          console.log('error', response['response'].errors);
          this.ui.showErrorDialogFromObject(response['response'].errors);
          return;
        }
        this.dialogRef.close({ gotoEdit, item: response['response']['data'][0] });
      });
    }
  }

  onSave(gotoEdit: boolean) {
    if (!this.metadata || this.syncingXml) {
      return;
    }
    if (this.editorType === 'mods') {
      this.readModsXml(() => this.saveMetadata(gotoEdit));
    } else {
      if (this.canSwitchEditor) {
        this.metadata = this.metadataEditor?.metadata || this.metadata;
      }
      this.saveMetadata(gotoEdit);
    }
  }

  private saveMetadata(gotoEdit: boolean) {
    if (this.isPage()) {
      this.savePage();
      return;
    }
    if (this.metadata.validate()) {
      if ( this.data.isWorkFlow) {
        this.saveJob(gotoEdit);
        return;
      }
      let data = `model=${this.metadata.model}`;
      data = `${data}&pid=${this.metadata.pid}`;
      data = `${data}&xml=${encodeURIComponent(this.metadata.toMods())}`;
      if (this.data.parent) {
        data = `${data}&parent=${this.data.parent}`;
      }
      this.api.createObject(data).subscribe((response: any) => {
        if (response['response'].errors) {
          if (response['response'].status === -4) {
            // Ukazeme dialog a posleme s validate=false
            //this.state = 'error';
            const messages = this.ui.extractErrorsAsString(response['response'].errors);
            if (response['response'].data === 'cantIgnore') {
              // #462 - replaced with row bellow - this.ui.showErrorSnackBar(messages);
              this.ui.showErrorDialogFromObject(response['response'].errors);
            } else {
              this.confirmSave(this.translator.instant('common.warning'), messages, false, gotoEdit);
            }
            return;
          } else {
            this.ui.showErrorDialogFromObject(response['response'].errors);
            this.state = 'error';
            return;
          }
        }
        const pid = response['response']['data'][0]['pid'];
        this.state = 'success';
        this.state = 'success';
        this.metadata.resetChanges();
        this.layout.clearPanelEditing();
        this.dialogRef.close({ gotoEdit, item: response['response']['data'][0] });
        // if (gotoEdit) {
        // } else {
        //   this.dialogRef.close(response['response']['data'][0]);
        // }

      });
    } else {
      // this.validating = true;
      setTimeout(() => {
        //this.layout.setMetadataResized();
        this.confirmSave(this.translator.instant('dialog.newMetadata.onSave.title'), this.translator.instant('dialog.newMetadata.onSave.alert'), false, gotoEdit);
      }, 10);
    }
  }

  confirmSave(title: string, message: string, validate: boolean, gotoEdit: boolean) {
    const data: SimpleDialogData = {
      title,
      message,
      alertClass: 'app-warn',
      btn1: {
        label: this.translator.instant('button.save'),
        value: 'yes',
        color: 'warn'
      },
      btn2: {
        label: this.translator.instant('button.doNotSave'),
        value: 'no',
        color: 'default'
      },
    };
    const dialogRef = this.dialog.open(SimpleDialogComponent, { 
      id: 'SimpleDialogComponent',
      data: data,
      panelClass: ['app-dialog-simple', 'app-form-view-' + this.userSettings.appearance]
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result === 'yes') {

        if ( this.data.isWorkFlow) {
          this.saveJob(gotoEdit);
          return;
        }
        let data = `model=${this.metadata.model}`;
        data = `${data}&pid=${this.metadata.pid}`;
        data = `${data}&xml=${encodeURIComponent(this.metadata.toMods())}`;
        if (this.data.parent) {
          data = `${data}&parent=${this.data.parent}`;
        }
        if (!validate) {      // kvuli vypnuti validace pri zalozeni noveho objektu
          data = `${data}&validate=${validate}`;
        }
        this.api.createObject(data).subscribe((response: any) => {
          if (response['response'].errors) {
            console.log('error', response['response'].errors);
            this.ui.showErrorDialogFromObject(response['response'].errors);
            this.state = 'error';
            return;
          }
          const pid = response['response']['data'][0]['pid'];
          this.state = 'success';
          this.metadata.resetChanges();
          this.layout.clearPanelEditing();
          this.dialogRef.close({ gotoEdit, item: response['response']['data'][0] });

        });
        this.validating = false;
      } else {
        // let el: any = document.querySelectorAll('app-new-metadata-dialog .mat-form-field-invalid input,app-new-metadata-dialog .mat-form-field-invalid mat-select')[0];
        // if (el) {
        //   el.focus();
        // }
        this.focusToFirstInvalid();
        this.layout.clearPanelEditing();
      }
    });
  }

  focusToFirstInvalid() {
    const els = document.querySelectorAll('app-new-metadata-dialog .mat-form-field-invalid input, app-new-metadata-dialog  .app-editor-containe .mat-form-field-invalid mat-select ');
    for (let i = 0; i < els.length; i++) {
      const el: any = els[i];
      if (el.clientHeight > 0) {
        el.focus();
        return;
      }
    };

  }

}
