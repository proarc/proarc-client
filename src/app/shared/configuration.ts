import { Injectable } from "@angular/core";
import { Sort } from "@angular/material/sort";
import json5 from "json5";
declare var APP_GLOBAL: { proarcUrl: string };


export interface TableColumn {
  field: string,
  selected: boolean,
  width: number,
  type: string, // 'string' | 'translated' | 'date' | 'datetime' | 'boolean'
}



export interface TableView {
  name: string, filters: { [field: string]: string }, cols: TableColumn[], sort: Sort, colors: ColorConfig[]
}

export interface ColorConfig { 
  field: string, color: string, bgcolor: string, operator: string, scope: string, value: string 
}



export interface Donator {
  code: string;
  label: { [language: string]: string };
}

@Injectable()
export class Configuration {


  private static readonly PERIODICAL_PAGE_PARENTS = new Set([
    'model:ndkperiodicalissue',
    'model:ndkperiodicalsupplement'
  ]);

  private static readonly MONOGRAPH_ONLY_PAGE_TYPES = new Set([
    'appendix',
    'frontispiece',
    'impressum',
    'edge',
    'imprimatur'
  ]);

  // proarcUrl: "http://proarc.inovatika.dev/api",
  //   proarcUrl: "/api",
  //   ga: "UA-159265713-1",
  proarcUrl = APP_GLOBAL.proarcUrl;

  //Theme properties
  primaryColor: string;
  accentColor: string;
  warnColor: string;
  darkTheme: boolean;
  cssVars: { name: string, value: string }[];

  exports: string[];
  organizations: string[];
  models: string[];
  defaultModel: string;
  showCommentEditor: boolean;
  showWorkflow: boolean;
  showLogoutCounter: boolean;
  sessionCheckRetryCount = 5;
  showUpgradeMods38 = true;
  topPageTypes: string[];
  pageTypes: string[];
  topLanguages: string[];
  languages: string[];
  topLocations: string[];
  identifiers: string[];
  topIdentifiers: string[];
  pagePositions: string[];
  chronicleIdentifiers: string[];
  oldprintIdentifiers: string[];
  eDocumentIdentifiers: string[];
  musicDocumentIdentifiers: string[];

  donators: Donator[];

  lang: string[];
  expandedModels: string[];
  showFooter: boolean;

  roleCodes: string[];
  updateInSource: boolean;
  // Loaded from the API; instance globals no longer define the supported models.
  catalogUpdateModels: string[] = [];
  exportUpdateCatalog = true;

  searchExpandTree: boolean;
  showSearchProcessor: boolean;

  navbarColor: string;
  workflowUrl: string;

  // origin = model nad kterym to lze spustit
  // originModel = vychozi model z ktereho se prevadi
  // model = model na ktery se prevadi
  modelChanges: { origin: string, dest: { model: string, originmodel: string, apiPoint: string }[] }[];

  showPageIndex: boolean;
  showPageIdentifiers: boolean;

  allowedCopyModels: string[];

  profiles: string[];

  public valueMap: { mapId: string, values: any[] }[];
  public info: {
    config: boolean, database: string, languageCs: boolean, languageCsEn: boolean, languageEn: boolean, rdflowVersion: string,
    revision: string,
    loginType?: string,
    storage: string,
    datastoreSize?: number | null,
    objectstoreSize?: number | null,
    usersSize?: number | null,
    storageSizeCalculatedAt?: string | null,
    timestamp: string,
    version: string
  };

  [key: string]: any; // This is to allow property asignement by name this[k] = o[k];

  fromJSON5(json: string) {

  }

  mergeConfig(c: any) {
    const o = json5.parse(c);
    const keys = Object.keys(o);
    keys.forEach(k => {
      this[k] = o[k];
    });
  }

  public isPage(model: string): boolean {
    return model === 'model:page' || model === 'model:ndkpage' || model === 'model:oldprintpage';
  }

  public getPageTypes(pageTypes: string[], parentModel?: string): string[] {
    const configuredPageTypes = new Set(this.pageTypes || []);
    const allowedPageTypes = pageTypes.filter(pageType => configuredPageTypes.has(pageType));
    if (!Configuration.PERIODICAL_PAGE_PARENTS.has(parentModel)) {
      return allowedPageTypes;
    }
    return allowedPageTypes.filter(pageType => !Configuration.MONOGRAPH_ONLY_PAGE_TYPES.has(pageType));
  }

  public isAudioPage(model: string): boolean {
    return model == 'model:ndkaudiopage';
  }

  public isMusicDocument(model: string): boolean {
    return model === 'model:ndkphonographcylinder' || model === 'model:ndkaudiodisc' || model === 'model:ndkdigitalaudio' || model === 'model:ndkmusicdocument'
      || model === 'model:ndksong' || model === 'model:ndktrack' || model === 'ndkaudiopage';
  }

  // public isVolume(): boolean {
  //   return this.model === 'model:ndkperiodicalvolume';
  // }

  // public isIssue(): boolean {
  //   return this.model === 'model:ndkperiodicalissue';
  // }

  public isChronicle(model: string): boolean {
    return model === 'model:chroniclevolume' || model === 'model:chronicletitle' || model === 'model:chroniclesupplement';
  }

  public isOldprint(model: string): boolean {
    return model === 'model:oldprintvolume' || model === 'model:oldprintsheetmusic' || model === 'model:oldprintmap'
      || model === 'model:oldprintgraphics' || model === 'model:oldprintomnibusvolume' || model === 'model:oldprintchapter'
      || model === 'model:oldprintmonographtitle' || model === 'model:oldprintsupplement'
      || model === 'model:oldprintmonographunit';
  }

  // public isTopLevel(): boolean {
  //   return !this.isPage() && !this.isVolume() && !this.isIssue();
  // }

  public isBdm(model: string): boolean {
    return model === 'model:bdmarticle';
  }

  public canContainPdf(model: string): boolean {
    return [
      'model:ndkeperiodical',
      'model:ndkeperiodicalvolume',
      'model:ndkeperiodicalissue',
      'model:ndkeperiodicalsupplement',
      'model:ndkearticle',
      'model:ndkemonographtitle',
      'model:ndkemonographvolume',
      'model:ndkemonographunit',
      'model:ndkemonographsupplement',
      'model:ndkechapter',
      'model:bdmarticle'
    ].indexOf(model) >= 0;
  }

  public getValueMap(mapId: string): any[] {
		// imageColor obcas vraci code a obcas value !!
		// const ic = this.parameters.find((p: any) => p.valueMapId === 'wf.valuemap.imageColor');
		// if (ic) {
		//   this.imageColor = this.imageColors.find(c => c.value === ic.value || c.code === ic.value).code;
		// }
		return this.valueMap.find(m => m.mapId === mapId).values;
	}

}
