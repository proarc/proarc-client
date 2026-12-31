import { Component, DestroyRef, effect, inject, input, output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslateModule } from '@ngx-translate/core';
import { Highlight } from 'ngx-highlightjs';
import { Subscription } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { LayoutService } from '../../services/layout-service';
import { EditorSwitcherComponent } from '../editor-switcher/editor-switcher.component';

@Component({
  selector: 'app-editor-dc',
  imports: [TranslateModule, MatButtonModule, MatIconModule, MatProgressBarModule,
    MatTooltipModule, Highlight, EditorSwitcherComponent],
  templateUrl: './editor-dc.component.html'
})
export class EditorDcComponent {
  panelType = input<string>('dc');
  onChangePanelType = output<string>();
  xml = '';
  state: 'none' | 'loading' | 'success' | 'error' = 'none';
  private request?: Subscription;
  private readonly destroyRef = inject(DestroyRef);

  constructor(public layout: LayoutService, private api: ApiService) {
    effect(() => {
      this.layout.lastSelectedItem();
      this.reload();
    });
    this.layout.shouldRefreshSelectedItem().pipe(takeUntilDestroyed()).subscribe(() => this.reload());
  }

  reload() {
    this.request?.unsubscribe();
    this.xml = '';
    const item = this.layout.lastSelectedItem();
    if (!item || item.notSaved) {
      this.state = 'none';
      return;
    }
    this.state = 'loading';
    this.request = this.api.getDc(item.pid, this.layout.batchId)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: xml => {
          this.xml = xml;
          this.state = 'success';
        },
        error: () => this.state = 'error'
      });
  }
}
