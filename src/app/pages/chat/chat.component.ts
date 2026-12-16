import { AfterViewChecked, Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { EMPTY, Subscription, combineLatest, timer } from 'rxjs';
import { distinctUntilChanged, expand, finalize, map } from 'rxjs/operators';
import { WorkflowConversation } from '../../model/workflow-conversation.model';
import { UserDirectoryEntry } from '../../model/user-directory-entry.model';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { conversationAuthor, conversationId } from '../../utils/conversation';

type ScrollPosition = {kind: 'bottom'} | {kind: 'target'} | {kind: 'anchor'; top: number; height: number};

@Component({
  selector: 'app-chat',
  imports: [DatePipe, FormsModule, RouterModule, TranslateModule, MatButtonModule, MatIconModule],
  templateUrl: './chat.component.html',
  styleUrl: './chat.component.scss'
})
export class ChatComponent implements OnInit, OnDestroy, AfterViewChecked {
  @ViewChild('messageList') messageList: ElementRef<HTMLDivElement>;
  messages: WorkflowConversation[] = [];
  users: UserDirectoryEntry[] = [];
  draft = '';
  loading = false;
  loadingOlder = false;
  loadingNewer = false;
  saving = false;
  loadFailed = false;
  olderFailed = false;
  newerFailed = false;
  saveFailed = false;
  targetMissing = false;
  hasOlder = false;
  hasNewer = false;
  newMessages = false;
  targetId: number | null = null;
  private readonly pageSize = 10;
  private forwardId = 0;
  private userId: number | null = null;
  private followingLatest = true;
  private pendingScroll: ScrollPosition | null = null;
  private lifetime = new Subscription();
  private session = new Subscription();

  constructor(private api: ApiService, public auth: AuthService,
    private route: ActivatedRoute, private router: Router) {}

  ngOnInit(): void {
    const target = this.route.queryParamMap.pipe(
      map(params => conversationId(params.get('conversationId'))), distinctUntilChanged());
    const account = timer(0, 1000).pipe(
      map(() => this.auth.user?.userId ?? null), distinctUntilChanged());
    this.lifetime.add(combineLatest([target, account]).subscribe(([id, userId]) => this.start(id, userId)));
  }

  ngOnDestroy(): void {
    this.session.unsubscribe();
    this.lifetime.unsubscribe();
  }

  private start(id: number | null, userId: number | null): void {
    this.session.unsubscribe();
    this.session = new Subscription();
    this.messages = [];
    this.users = [];
    if (this.userId !== userId) this.draft = '';
    this.userId = userId;
    this.pendingScroll = null;
    this.targetId = id;
    this.forwardId = 0;
    this.followingLatest = id === null;
    this.loading = this.loadingOlder = this.loadingNewer = this.saving = false;
    this.loadFailed = this.olderFailed = this.newerFailed = this.saveFailed = false;
    this.targetMissing = this.hasOlder = this.hasNewer = this.newMessages = false;
    if (userId === null || this.auth.user?.userId !== userId) return;
    this.load();
    this.session.add(this.api.getConversationUsers().subscribe({
      next: users => this.users = users,
      error: () => {} // Author IDs remain visible when the directory is unavailable.
    }));
    this.session.add(timer(10000, 10000).subscribe(() => {
      if (this.followingLatest && !document.hidden) this.loadNewer();
    }));
  }

  load(): void {
    if (this.busy || !this.auth.user) return;
    this.loading = true;
    this.loadFailed = false;
    const query = this.targetId === null ? {} : {beforeId: this.targetId + 1};
    this.session.add(this.api.getChatMessages({...query, limit: this.pageSize}).pipe(
      finalize(() => this.loading = false)
    ).subscribe({
      next: messages => {
        this.messages = this.merge([], messages);
        this.forwardId = this.messages.at(-1)?.id ?? 0;
        this.hasOlder = messages.length === this.pageSize;
        this.hasNewer = this.targetId !== null;
        this.targetMissing = this.targetId !== null && !this.messages.some(item => item.id === this.targetId);
        this.pendingScroll = this.targetId === null ? {kind: 'bottom'} : {kind: 'target'};
      },
      error: () => this.loadFailed = true
    }));
  }

  get busy(): boolean { return this.loading || this.loadingOlder || this.loadingNewer; }

  onScroll(): void {
    const element = this.messageList?.nativeElement;
    if (!element) return;
    if (this.atBottom()) this.newMessages = false;
    if (element.scrollTop <= 48 && !this.olderFailed) this.loadOlder();
  }

  loadOlder(): void {
    if (this.busy || this.saving || !this.hasOlder || !this.messages.length || !this.auth.user) return;
    this.loadingOlder = true;
    this.olderFailed = false;
    this.session.add(this.api.getChatMessages({beforeId: this.messages[0].id, limit: this.pageSize}).pipe(
      finalize(() => this.loadingOlder = false)
    ).subscribe({
      next: messages => {
        const element = this.messageList?.nativeElement;
        if (element) this.pendingScroll = {kind: 'anchor', top: element.scrollTop, height: element.scrollHeight};
        this.messages = this.merge(this.messages, messages);
        this.hasOlder = messages.length === this.pageSize;
      },
      error: () => this.olderFailed = true
    }));
  }

  loadNewer(): void {
    if (this.busy || this.loadFailed || !this.auth.user) return;
    this.loadingNewer = true;
    this.newerFailed = false;
    const catchUp = this.followingLatest;
    this.session.add(this.api.getChatMessages({afterId: this.forwardId, limit: this.pageSize}).pipe(
      expand(page => catchUp && page.length === this.pageSize
        ? this.api.getChatMessages({afterId: page[page.length - 1].id, limit: this.pageSize})
        : EMPTY, 1),
      finalize(() => this.loadingNewer = false)
    ).subscribe({
      next: messages => {
        const atBottom = this.atBottom();
        const existing = new Set(this.messages.map(item => item.id));
        const added = messages.some(item => !existing.has(item.id));
        this.messages = this.merge(this.messages, messages);
        if (messages.length) this.forwardId = messages[messages.length - 1].id;
        this.hasNewer = messages.length === this.pageSize;
        if (!this.hasNewer) this.followingLatest = true;
        if (added && atBottom && catchUp) this.pendingScroll = {kind: 'bottom'};
        else if (added) this.newMessages = true;
      },
      error: () => this.newerFailed = true
    }));
  }

  send(): void {
    const comment = this.draft.trim();
    if (!comment || !this.auth.user || this.loading || this.loadFailed || this.saving) return;
    this.saving = true;
    this.saveFailed = false;
    const fromHistory = !this.followingLatest;
    this.session.add(this.api.sendChatMessage(comment).pipe(
      finalize(() => this.saving = false)
    ).subscribe({
      next: message => {
        this.draft = '';
        if (fromHistory) {
          this.latest();
          return;
        }
        // Do not advance forwardId: another author's earlier message may still be in flight.
        this.messages = this.merge(this.messages, [message]);
        this.pendingScroll = {kind: 'bottom'};
        this.newMessages = false;
      },
      error: () => this.saveFailed = true
    }));
  }

  latest(): void {
    if (this.targetId !== null) {
      this.router.navigate([], {relativeTo: this.route, queryParams: {conversationId: null}, queryParamsHandling: 'merge'});
    } else {
      this.newMessages = false;
      this.pendingScroll = {kind: 'bottom'};
    }
  }

  author(userId: number): string {
    const user = this.users.find(item => item.userId === userId)
      || (this.auth.user?.userId === userId ? this.auth.user : null);
    return conversationAuthor(user, userId);
  }

  ngAfterViewChecked(): void {
    const element = this.messageList?.nativeElement;
    if (!element || !this.pendingScroll) return;
    const position = this.pendingScroll;
    this.pendingScroll = null;
    if (position.kind === 'anchor') {
      element.scrollTop = position.top + element.scrollHeight - position.height;
    } else if (position.kind === 'target') {
      const target = element.querySelector<HTMLElement>('[data-message-id="' + this.targetId + '"]');
      if (target) element.scrollTop += target.getBoundingClientRect().top - element.getBoundingClientRect().top
        - element.clientHeight / 2 + target.offsetHeight / 2;
    } else {
      element.scrollTop = element.scrollHeight;
    }
  }

  private atBottom(): boolean {
    const element = this.messageList?.nativeElement;
    return !element || element.scrollHeight - element.scrollTop - element.clientHeight <= 48;
  }

  private merge(existing: WorkflowConversation[], incoming: WorkflowConversation[]): WorkflowConversation[] {
    return [...new Map([...existing, ...incoming].map(item => [item.id, item])).values()]
      .sort((left, right) => left.id - right.id);
  }
}
