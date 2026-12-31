import { ApplicationConfig, importProvidersFrom, inject, provideAppInitializer, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';

import { routes } from './app.routes';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { HttpClient, provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { TranslateService, TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { TranslateHttpLoader } from '@ngx-translate/http-loader';
import { AuthService } from './services/auth.service';
import { bearerInterceptor } from './shared/bearer.interceptor';
import { Configuration } from './shared/configuration';
import { ApiService } from './services/api.service';
import { UserSettings, UserSettingsService } from './shared/user-settings';
import { UIService } from './services/ui.service';
import { LayoutService } from './services/layout-service';
import { provideHighlightOptions } from 'ngx-highlightjs';
import { DATE_PIPE_DEFAULT_OPTIONS, DatePipe } from '@angular/common';
import { provideNativeDateAdapter } from '@angular/material/core';
import { provideMaterialCssVars } from "angular-material-css-vars";
import { FundService } from './services/fund.service';
import { MatDialog } from '@angular/material/dialog';
import { ProarcMatDialog } from './shared/proarc-mat-dialog';
import { MatIconRegistry } from '@angular/material/icon';
import { DomSanitizer } from '@angular/platform-browser';
import { WfConfiguration } from './pages/workflow2/wf-configuration';


export function createTranslateLoader(http: HttpClient) {
  return new TranslateHttpLoader(http, 'assets/i18n/', '.json?v=' + Date.now());
}

function initializeApp(auth: AuthService) {
  return auth.initializeApp();
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideAnimationsAsync(),
    provideHttpClient(withInterceptors([bearerInterceptor])),
    provideAppInitializer(() => {
      const icons = inject(MatIconRegistry);
      const sanitizer = inject(DomSanitizer);
      for (const name of ['mods', 'premis', 'copyright', 'mods-xml', 'dc-xml', 'premis-xml', 'copyright-xml']) {
        icons.addSvgIcon(name, sanitizer.bypassSecurityTrustResourceUrl(`assets/img/icons/${name}.svg`));
      }
    }),
    provideNativeDateAdapter(),
    provideMaterialCssVars({
      // all optional
      isAutoContrast: true,
      primary: "#3f51b5",
      // ...
    }),
    provideAppInitializer(() => initializeApp(inject(AuthService))),
    { provide: MatDialog, useClass: ProarcMatDialog },
    importProvidersFrom(TranslateModule.forRoot({
      loader: {
        provide: TranslateLoader,
        useFactory: (createTranslateLoader),
        deps: [HttpClient]
      }
    })),
    provideHighlightOptions({
      fullLibraryLoader: () => import('highlight.js')
    }),



    //{provide: DATE_PIPE_DEFAULT_OPTIONS, useValue: {timezone: '+0000'}},
    TranslateService, DatePipe, UserSettings,
    Configuration, ApiService, AuthService, FundService, UIService, UserSettingsService,
    LayoutService, WfConfiguration
  ]
};


