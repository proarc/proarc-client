import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslateModule } from '@ngx-translate/core';
import { map, Subscription, switchMap } from 'rxjs';
import { OcrOptions, OcrProvider, TuzkaOcrDomain } from '../../model/ocr-options.model';
import { PeroModel } from '../../model/pero.model';
import { ApiService } from '../../services/api.service';
import { UserSettings } from '../../shared/user-settings';

@Component({
  selector: 'app-ocr-selection',
  imports: [FormsModule, MatButtonModule, MatFormFieldModule, MatProgressBarModule,
    MatSelectModule, MatTooltipModule, TranslateModule],
  templateUrl: './ocr-selection.component.html',
  styleUrls: ['./ocr-selection.component.scss']
})
export class OcrSelectionComponent implements OnChanges, OnDestroy {
  @Input() selection: OcrOptions = {};
  @Input() profileId?: string;
  @Output() selectionChange = new EventEmitter<OcrOptions>();
  @Output() validChange = new EventEmitter<boolean>();

  engines: PeroModel[] = [];
  domains: TuzkaOcrDomain[] = [];
  state: 'idle' | 'loading' | 'ready' | 'error' = 'idle';
  effectiveProvider?: OcrProvider;
  private activeContext?: string;
  private request?: Subscription;
  private destroyed = false;

  constructor(private api: ApiService, public settings: UserSettings) { }

  ngOnChanges() {
    const context = this.contextKey();
    if (context !== this.activeContext) {
      // Input changes can happen while the parent is being checked.
      queueMicrotask(() => {
        if (!this.destroyed && context === this.contextKey() && context !== this.activeContext) {
          this.loadModels();
        }
      });
    }
  }

  private contextKey(): string {
    return this.profileId || '';
  }

  selectEngine(engine: string) {
    this.updateModel(engine ? {ocrProvider: 'pero', peroOcrEngine: engine} : {});
  }

  selectDomain(domain: string) {
    this.updateModel(domain ? {ocrProvider: 'tuzka', tuzkaOcrEngine: domain} : {});
  }

  private updateModel(selection: OcrOptions) {
    this.selection = selection;
    this.activeContext = this.contextKey();
    this.selectionChange.emit(this.selection);
  }

  loadModels() {
    this.request?.unsubscribe();
    const context = this.contextKey();
    if (this.activeContext !== undefined && this.activeContext !== context) {
      // A model selected for the previous profile must not override this profile.
      this.updateModel({});
    }
    this.activeContext = context;
    this.effectiveProvider = undefined;
    this.engines = [];
    this.domains = [];
    this.state = 'loading';
    this.validChange.emit(!this.selection.ocrProvider);
    this.request = this.api.getOcrDefaults(this.profileId).pipe(switchMap(settings => {
      this.effectiveProvider = settings.ocrProvider;
      return settings.ocrProvider === 'pero'
        ? this.api.getPero(this.profileId).pipe(map(engines => ({engines, domains: [] as TuzkaOcrDomain[]})))
        : this.api.getTuzkaOcrDomains(this.profileId).pipe(map(domains => ({engines: [] as PeroModel[], domains})));
    })).subscribe({
      next: models => {
        this.engines = models.engines;
        this.domains = models.domains.filter(domain => domain.id !== 'default');
        this.state = 'ready';
        this.validChange.emit(!this.selection.ocrProvider || !this.empty);
      },
      error: () => this.failed()
    });
  }

  private failed() {
    this.state = 'error';
    // Choosing the server's defaults remains possible when discovery is unavailable.
    this.validChange.emit(!this.selection.ocrProvider);
  }

  get empty(): boolean {
    return this.state === 'ready' && this.engines.length === 0 && this.domains.length === 0;
  }

  domainTranslationKey(id: string): string {
    return ['default', 'print', 'handwritten', 'kramarky'].includes(id) ? 'ocr.domains.' + id : null;
  }

  ngOnDestroy() {
    this.destroyed = true;
    this.request?.unsubscribe();
  }
}
