import { Component, computed, effect, input, output } from '@angular/core';
import { Subscription } from 'rxjs';
import { ILayoutPanel } from '../../dialogs/layout-admin/layout-admin.component';
import { UIService } from '../../services/ui.service';
import { Configuration } from '../../shared/configuration';

import { TranslateModule } from '@ngx-translate/core';
import { DocumentItem } from '../../model/documentItem.model';
import { EditorModsComponent } from "../../editors/editor-mods/editor-mods.component";
import { EditorDcComponent } from '../../editors/editor-dc/editor-dc.component';
import { EditorStructureComponent } from "../../editors/editor-structure/editor-structure.component";
import { EditorOcrComponent } from "../../editors/editor-ocr/editor-ocr.component";
import { MediaComponent } from "../media/media.component";
import { ViewerComponent } from "../viewer/viewer.component";
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { EditorCommentComponent } from "../../editors/editor-comment/editor-comment.component";
import { EditorAtmComponent } from "../../editors/editor-atm/editor-atm.component";
import { EditorAtmMultipleComponent } from "../../editors/editor-atm/editor-atm-multiple.component";
import { EditorPageComponent } from "../../editors/editor-page/editor-page.component";
import { EditorPagesComponent } from "../../editors/editor-pages/editor-pages.component";
import { EditorAudioPagesComponent } from "../../editors/editor-audioPages/editor-audioPages.component";
import { EditorAudioPageComponent } from "../../editors/editor-audioPage/editor-audioPage.component";
import { EditorTreeComponent } from "../../editors/editor-tree/editor-tree.component";
import { EditorMetadataComponent } from "../../editors/editor-metadata/editor-metadata.component";
import { SongComponent } from "../song/song.component";
import { UserSettings } from '../../shared/user-settings';
import { LayoutService } from '../../services/layout-service';
import { EditorIssuesComponent } from "../../editors/editor-issues/editor-issues.component";
import { EditorSwitcherComponent } from '../../editors/editor-switcher/editor-switcher.component';
import { EditorPremisComponent } from '../../editors/editor-premis/editor-premis.component';

@Component({
  selector: 'app-panel',
  imports: [TranslateModule, EditorModsComponent, EditorDcComponent, EditorStructureComponent, EditorOcrComponent, MediaComponent, ViewerComponent, MatCardModule, MatIconModule, EditorCommentComponent, EditorAtmComponent, EditorAtmMultipleComponent, EditorPageComponent, EditorPagesComponent, EditorAudioPagesComponent, EditorAudioPageComponent, EditorTreeComponent, EditorMetadataComponent, SongComponent, EditorIssuesComponent, EditorSwitcherComponent, EditorPremisComponent],
  templateUrl: './panel.component.html',
  styleUrl: './panel.component.scss'
})
export class PanelComponent {

  panel = input<ILayoutPanel>();
  panelType: string;
  onIngest = output<boolean>();

  itemModel: string;
  numOfSelected = input<number>();
  showPagesEditor: boolean;
  showAudioPagesEditor: boolean;
  showIssuesEditor: boolean;
  canContainImage: boolean;

  lastSelectedItem = input<DocumentItem>();
  rootItem = input<DocumentItem>();
  imageInfo: { pid: string, dsid: string, width?: number, height?: number };


  subscriptions: Subscription[] = [];

  formHighlighting: boolean;

  constructor(
    public config: Configuration,
    public settings: UserSettings,
    private layout: LayoutService,
    private ui: UIService) {
    effect(() => {
      const lastSelectedItem = this.lastSelectedItem();
      if (!lastSelectedItem) {
        return;
      }
      this.selectSupportedMetadataEditor(lastSelectedItem);
      this.itemModel = this.itemType(lastSelectedItem);
      this.imageInfo = { pid: lastSelectedItem.pid, dsid: 'FULL' };
      this.canContainImage = lastSelectedItem.canContainImage();
      this.showPagesEditor = this.isPagesEditor(this.numOfSelected(), lastSelectedItem);
      this.showAudioPagesEditor = this.isAudioPagesEditor(this.numOfSelected(), lastSelectedItem);
      this.showIssuesEditor = this.isIssuesEditor(this.numOfSelected());
      })
  }

  ngOnInit(): void {
    this.panelType = this.panel().type;
    this.selectSupportedMetadataEditor(this.lastSelectedItem());
    this.formHighlighting = this.settings.formHighlighting;

  }

  public isIssuesEditor(numOfSelected: number): boolean {
    let ret = true;
    if (numOfSelected < 2) {
      return false;
    }
    this.layout.getSelected().forEach(i => {
      if (i.model !== 'model:ndkperiodicalsupplement'
        && i.model !== 'model:ndkperiodicalissue'
        && i.model !== 'model:ndkeperiodicalsupplement'
        && i.model !== 'model:ndkeperiodicalissue'
        && i.model !== 'model:ndkmonographvolume'
        && i.model !== 'model:ndkmonographunit'
        && i.model !== 'model:ndkclippingunit'
        && i.model !== 'model:ndkclippingindex'
        && i.model !== 'model:ndkcardindex'
        && i.model !== 'model:ndkmonographsupplement'
        && i.model !== 'model:ndkemonographvolume'
        && i.model !== 'model:ndkemonographunit'
        && i.model !== 'model:ndkemonographsupplement') {
        ret = false;
        return;
      }
    })
    return ret;
  }

  public isPagesEditor(numOfSelected: number, lastSelectedItem: DocumentItem): boolean {
    return numOfSelected > 1 && lastSelectedItem.isPage();
  }

  public isAudioPagesEditor(numOfSelected: number, lastSelectedItem: DocumentItem): boolean {
    return numOfSelected > 1 && lastSelectedItem.isAudioPage();
    // if (this.getNumOfSelected() < 2) {
    //   return false;
    // }
    // let count = 0;
    // for (const child of this.items) {
    //   if (child.selected) {
    //     count += 1;
    //     if (!child.isAudioPage()) {
    //       return false;
    //     }
    //   }
    // }
    // return count > 0;
  }

  isInactiveForMultipleSelection(): boolean {
    if (this.numOfSelected() < 2) {
      return false;
    }
    switch (this.panelType) {
      case 'tree':
      case 'structure-list':
      case 'structure-grid':
      case 'structure-icons':
      case 'image':
      case 'media':
      case 'song':
        return false;
      case 'metadata':
        return !this.showPagesEditor && !this.showAudioPagesEditor && !this.showIssuesEditor;
      case 'atm':
        return this.layout.type !== 'repo';
      default:
        return true;
    }
  }

  changePanelType(newType: string) {
    this.panelType = newType;
  }

  private selectSupportedMetadataEditor(item: DocumentItem): void {
    if (!item || item.notSaved || !item.model || this.layout.type !== 'repo' || this.layout.batchId != null ||
        !['premis', 'premisXML', 'copyrightMD', 'copyrightMDXML'].includes(this.panelType)) {
      return;
    }
    const xmlMode = this.panelType.endsWith('XML');
    if (item.isPage()) {
      this.panelType = xmlMode ? 'premisXML' : 'premis';
    } else if (!item.isAudioPage()) {
      this.panelType = xmlMode ? 'copyrightMDXML' : 'copyrightMD';
    }
  }

  passOnIngest() {
    this.onIngest.emit(true);
  }

  itemType(lastSelectedItem: DocumentItem): string {
    if (!lastSelectedItem) {
      return null;
    }
    if (lastSelectedItem.isPage()) {
      return 'page';
    }
    if (lastSelectedItem.isAudioPage()) {
      return 'song';
    }
    if (lastSelectedItem.isAudioPage()) {
      return 'song';
    }
    return null;
  }

}
