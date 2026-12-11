/**
 * Command palette (fineract-dbug #497, ADR-0078): the top-bar magnifier and Ctrl+K open a box that finds any
 * page or action by name. Members and accounts are handed to Mifos's own search page.
 */
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  computed,
  inject,
  signal,
  viewChild
} from '@angular/core';
import { style, animate, transition, trigger } from '@angular/animations';
import { Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatTooltip } from '@angular/material/tooltip';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';
import { AuthenticationService } from 'app/core/authentication/authentication.service';
import { navSections } from 'app/core/shell/sidenav/nav-items';
import { KeyboardShortcutsConfiguration } from 'app/keyboards-shortcut-config';
import { environment } from '../../environments/environment';
import { ROUTE_PAGES } from './page-index/pages.generated';
import { ComplianceService } from 'app/compliance/compliance.service';
import { PalettePage, PageTexts, buildPages, canOpen, complianceShows, score } from './palette-pages';

/** A page as the palette shows it. */
interface Result {
  page: PalettePage;
  texts: PageTexts;
  open: boolean;
  shortcut?: string;
}

const RECENT_KEY = 'mifosxCommandPaletteRecent';
const RECENT_MAX = 5;
const SHOWN_MAX = 8;
const LOCKED_MAX = 3;
/** What Mifos's own search pop-up searches by default. */
const MEMBER_RESOURCES = 'clients,clientIdentifiers,groups,savings,shares,loans';

@Component({
  selector: 'mifosx-command-palette',
  templateUrl: './command-palette.component.html',
  styleUrls: ['./command-palette.component.scss'],
  animations: [
    trigger('backdropFade', [
      transition(':enter', [
        style({ opacity: 0 }),
        animate('180ms ease-out', style({ opacity: 1 }))
      ])
      // No fade on close: a box still fading out when Ctrl+K opened the next one showed two boxes.
    ])
  ],
  imports: [
    ...STANDALONE_SHARED_IMPORTS,
    MatIconButton,
    MatIcon,
    MatTooltip,
    FaIconComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CommandPaletteComponent {
  private router = inject(Router);
  private translate = inject(TranslateService);
  private authentication = inject(AuthenticationService);
  private compliance = inject(ComplianceService);

  private input = viewChild<ElementRef<HTMLInputElement>>('queryInput');

  private readonly pages = buildPages(navSections, ROUTE_PAGES);
  private readonly shortcuts = shortcutsByPath();

  readonly visible = signal(false);
  readonly query = signal('');
  readonly active = signal(0);
  /** Page texts in the language of the moment the box opened. */
  private readonly results = signal<Result[]>([]);

  readonly shown = computed<Result[]>(() => {
    const query = this.query().trim();
    const all = this.results();
    if (query === '') {
      const recent = readRecent();
      return recent.map((path) => all.find((r) => r.page.path === path && r.open)).filter((r): r is Result => !!r);
    }
    const scored = all
      .map((r) => ({ r, s: score(query, r.page, r.texts) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s);
    const open = scored.filter((x) => x.r.open).slice(0, SHOWN_MAX);
    const locked = scored.filter((x) => !x.r.open).slice(0, LOCKED_MAX);
    return [
      ...open,
      ...locked
    ].map((x) => x.r);
  });

  /** Rows the arrow keys move over: the pages, then "find members" when there is a query. */
  readonly rowCount = computed(() => this.shown().length + (this.query().trim() ? 1 : 0));

  @HostListener('document:keydown', ['$event'])
  onDocumentKey(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.toggle();
    } else if (event.key === 'Escape' && this.visible()) {
      this.close();
    }
  }

  toggle(): void {
    if (this.visible()) {
      this.close();
      return;
    }
    const access = this.compliance.access();
    this.results.set(this.pages.filter((page) => complianceShows(page, access)).map((page) => this.result(page)));
    this.query.set('');
    this.active.set(0);
    this.visible.set(true);
    setTimeout(() => this.input()?.nativeElement.focus(), 30);
  }

  close(): void {
    this.visible.set(false);
  }

  onInput(value: string): void {
    this.query.set(value);
    this.active.set(0);
  }

  onKey(event: KeyboardEvent): void {
    const rows = this.rowCount();
    if (event.key === 'ArrowDown' && rows) {
      event.preventDefault();
      this.active.set((this.active() + 1) % rows);
    } else if (event.key === 'ArrowUp' && rows) {
      event.preventDefault();
      this.active.set((this.active() - 1 + rows) % rows);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      this.choose(this.active());
    }
  }

  /** Opens row `index`: a page, or Mifos's member search after the pages. */
  choose(index: number): void {
    const result = this.shown()[index];
    if (result) {
      if (!result.open) return;
      rememberRecent(result.page.path);
      this.close();
      this.router.navigateByUrl(result.page.path);
    } else if (this.query().trim()) {
      const query = this.query().trim();
      this.close();
      this.router.navigate(['/search'], { queryParams: { query, resource: MEMBER_RESOURCES } });
    }
  }

  lockedBy(page: PalettePage): string {
    return typeof page.permission === 'string' ? page.permission : (page.permission ?? []).join(' / ');
  }

  private result(page: PalettePage): Result {
    const credentials = this.authentication.getCredentials();
    const texts: PageTexts = {
      name: this.label(page.label),
      english: englishOf(page.label),
      trail: page.trail.map((t) => this.label(t)).join(' › ')
    };
    return {
      page,
      texts,
      open: canOpen(page, credentials?.permissions ?? [], environment.productionModeEnableRBAC),
      shortcut: this.shortcuts.get(page.path)
    };
  }

  /** A menu key translated, or an English route title through the keys Mifos's breadcrumbs use. */
  private label(text: string): string {
    for (const key of [
      text,
      'labels.text.' + text,
      'labels.menus.' + text,
      'labels.heading.' + text
    ]) {
      const found = this.translate.instant(key);
      if (typeof found === 'string' && found !== key) return found;
    }
    return text;
  }
}

/** The English words of a translation key ("labels.menus.Loan Aging" is "Loan Aging"), or the text itself. */
export function englishOf(text: string): string {
  return /^[A-Za-z]+(\.[A-Za-z]+)*\./.test(text) ? text.slice(text.lastIndexOf('.') + 1) : text;
}

/** Mifos's keyboard shortcuts by page path, as "Ctrl+N". */
function shortcutsByPath(): Map<string, string> {
  const map = new Map<string, string>();
  for (const b of new KeyboardShortcutsConfiguration().buttonsArray) {
    if (!b.route) continue;
    const keys = [
      b.ctrlKey && 'Ctrl',
      b.altKey && 'Alt',
      b.shiftKey && 'Shift',
      b.key.toUpperCase()
    ].filter(Boolean);
    map.set('/' + b.route.replace(/^\//, ''), keys.join('+'));
  }
  return map;
}

function readRecent(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((v) => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function rememberRecent(path: string): void {
  const recent = [
    path,
    ...readRecent().filter((p) => p !== path)
  ].slice(0, RECENT_MAX);
  localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
}
