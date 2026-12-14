/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/** Angular Imports */
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  EventEmitter,
  Input,
  Output,
  TemplateRef,
  ViewChild,
  inject
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { NavigationEnd, Router, RouterLinkActive } from '@angular/router';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs/operators';
import { MatIcon } from '@angular/material/icon';
import { MatTooltip } from '@angular/material/tooltip';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';

/** Custom Services */
import { PopoverService } from '../../../configuration-wizard/popover/popover.service';
import { ConfigurationWizardService } from '../../../configuration-wizard/configuration-wizard.service';

/** Custom Imports */
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';
import { NavModule, NavPage, modulePermission, navSections } from './nav-items';
import { placeOf } from 'app/compliance/compliance-places';
import { ComplianceService } from 'app/compliance/compliance.service';

/**
 * Sidenav component: brand, Home and the module menus. Expanded, a module's pages open in
 * place; collapsed, only icons show and a module's pages open in a menu beside it.
 */
@Component({
  selector: 'mifosx-sidenav',
  templateUrl: './sidenav.component.html',
  styleUrls: ['./sidenav.component.scss'],
  imports: [
    ...STANDALONE_SHARED_IMPORTS,
    NgTemplateOutlet,
    RouterLinkActive,
    MatIcon,
    MatTooltip,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SidenavComponent implements AfterViewInit {
  private router = inject(Router);
  configurationWizardService = inject(ConfigurationWizardService);
  private popoverService = inject(PopoverService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private destroyRef = inject(DestroyRef);
  readonly compliance = inject(ComplianceService);

  /** True if sidenav is in collapsed state. */
  @Input() sidenavCollapsed: boolean;
  /** Shown as an overlay (phones, small tablets): it covers the toolbar's toggle, so it needs its own close. */
  @Input() overlay = false;
  /** Emits when a link is followed, so the handset drawer can close. */
  @Output() navigate = new EventEmitter<void>();

  readonly sections = navSections;
  readonly modulePermission = modulePermission;
  /** The compliance place of the current page, for the Compliance group's highlight. */
  readonly place = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => placeOf((event as NavigationEnd).urlAfterRedirects))
    ),
    { initialValue: placeOf(this.router.url) }
  );

  /** A module's pages; the Compliance group's only where a compliance permission is held by name. */
  pagesOf(item: NavModule): NavPage[] {
    const pages = item.children ?? [];
    return item.compliance ? pages.filter((page) => this.compliance.can(...[page.permission ?? []].flat())) : pages;
  }

  /** The count beside a compliance place: what waits there; red when something is late, amber when due soon. */
  countOf(page: NavPage): { count: number; tone: 'bad' | 'warn' | '' } | null {
    const today = this.compliance.todayAnswer();
    if (!page.compliancePlace || !today) {
      return null;
    }
    if (page.compliancePlace === 'TODAY') {
      const count = today.late.total + today.soon.total;
      return count ? { count, tone: today.late.total ? 'bad' : 'warn' } : null;
    }
    const t = today.places[page.compliancePlace];
    return t?.waiting ? { count: t.waiting, tone: t.late ? 'bad' : t.soon ? 'warn' : '' } : null;
  }

  /** Labels of the open modules; opening one closes the others. */
  openModules = new Set<string>();

  /* Reference of the brand */
  @ViewChild('logo') logo: ElementRef<any>;
  /* Template for popover on the brand */
  @ViewChild('templateLogo') templateLogo: TemplateRef<any>;

  /** Opens or closes a module's pages. */
  toggle(item: NavModule) {
    const wasOpen = this.openModules.has(item.label);
    this.openModules.clear();
    if (!wasOpen) {
      this.openModules.add(item.label);
    }
  }

  private revealedHeader: HTMLElement | null = null;
  private lastClick = 0;
  /** The menu's scroll as it was before a page reload: kept as it was, not sent to the active module. */
  private firstNavigationDone = false;
  private reloaded: { top: number; pad: string } | null = null;

  /**
   * Scrolls the current page's link into view, once its module has opened and the list has rendered.
   * Called on load, after each navigation, and by the shell when the overlay sidebar opens.
   */
  revealActive(show = false) {
    // One selector list would match the module's header first (it precedes its pages in the DOM), so try the page first.
    // a beat after the module opens and the previous one closes, so the heights measured below are the final ones
    setTimeout(
      () => {
        const el: HTMLElement = this.host.nativeElement;
        const menu = el.querySelector<HTMLElement>('.menu');
        if (this.reloaded) {
          menu.style.paddingBottom = this.reloaded.pad;
          menu.scrollTop = this.reloaded.top;
          menu.style.visibility = '';
          return;
        }
        const header = el.querySelector<HTMLElement>('.module.active > .row');
        // sign-in lands on one page and redirects to another, so also count a change of active module as the first reveal
        const moved = header !== this.revealedHeader;
        this.revealedHeader = header;
        if ((show || moved) && header) {
          // only as much room under the menu as this module needs to reach the top, none for the others
          menu.style.paddingBottom = '';
          const below =
            menu.scrollHeight -
            (header.getBoundingClientRect().top - menu.getBoundingClientRect().top + menu.scrollTop);
          menu.style.paddingBottom = `${Math.max(0, menu.clientHeight - below + 12)}px`;
          menu.scrollTop += header.getBoundingClientRect().top - menu.getBoundingClientRect().top - 12;
        } else {
          if (!header) {
            menu.style.paddingBottom = '';
          }
          (el.querySelector('.page.active') ?? el.querySelector('a.row.active, .module.active > .row'))?.scrollIntoView(
            {
              block: 'nearest'
            }
          );
        }
        if (show) {
          menu.style.visibility = '';
        }
      },
      show ? 300 : 50
    ); // the overlay drawer is still sliding in at first, so measure later when sending the module to the top
  }

  /** Opens the module holding the current page, as its pages become active. */
  onActiveChange(item: NavModule, active: boolean) {
    if (active) {
      this.openModules.clear();
      this.openModules.add(item.label);
    }
  }

  /**
   * To show the configuration wizard popover.
   */
  ngAfterViewInit() {
    // asked afresh at each sign-in: the shell, and with it this sidebar, is created after signing in
    // The Compliance entry appears once this answers and pushes the menu down, so the menu stays hidden until then
    // and is shown already scrolled; otherwise it visibly jumps. The timer shows it anyway if the answer is slow.
    this.host.nativeElement.querySelector<HTMLElement>('.menu').style.visibility = 'hidden';
    setTimeout(() => this.revealActive(true), 1000);
    // Items gated by permission render after sign-in and push the active module down: keep it at the top while the
    // menu settles, and stop at the first touch or after 3 seconds.
    const menu: HTMLElement = this.host.nativeElement.querySelector('.menu');
    // a reload keeps the menu where it was; only sign-in, redirects and typed addresses send the module to the top
    const saved = sessionStorage.getItem('mifosx.sidenav.scroll');
    sessionStorage.removeItem('mifosx.sidenav.scroll');
    this.reloaded = saved ? JSON.parse(saved) : null;
    const remember = () =>
      sessionStorage.setItem(
        'mifosx.sidenav.scroll',
        JSON.stringify({ top: menu.scrollTop, pad: menu.style.paddingBottom })
      );
    window.addEventListener('beforeunload', remember);
    this.destroyRef.onDestroy(() => window.removeEventListener('beforeunload', remember));
    const settling = new MutationObserver(() => this.revealActive(true));
    const stopSettling = () => settling.disconnect();
    settling.observe(menu, { childList: true, subtree: true });
    [
      'wheel',
      'touchstart',
      'keydown',
      'pointerdown'
    ].forEach((e) =>
      menu.addEventListener(
        e,
        () => {
          stopSettling();
          this.reloaded = null;
        },
        { once: true }
      )
    );
    setTimeout(stopSettling, 3000);
    // the overlay drawer on phones is hidden until opened: send the module to the top each time it appears
    let shown = menu.clientHeight > 0;
    const shownObserver = new ResizeObserver(() => {
      const nowShown = menu.clientHeight > 0;
      if (nowShown && !shown) {
        this.revealActive(true);
      }
      shown = nowShown;
    });
    shownObserver.observe(menu);
    this.destroyRef.onDestroy(() => shownObserver.disconnect());
    menu.addEventListener('click', () => {
      this.lastClick = Date.now();
    });
    this.compliance
      .loadAccess(true)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((access) => {
        if (access.showMenu) {
          this.refreshCounts();
        }
        this.revealActive(true);
      });
    this.revealActive();
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((event) => {
        // a click in the sidebar must not move it; only sign-in, redirects and typed addresses scroll it
        // (a slow page can finish loading seconds after the click)
        // the page's own first navigation, which can finish seconds after a reload, must not move the menu either;
        // the next one (a typed address) is a new visit and does
        if (this.reloaded && this.firstNavigationDone) {
          this.reloaded = null;
        }
        this.firstNavigationDone = true;
        if (Date.now() - this.lastClick >= 10000) {
          this.revealActive();
        }
        // the counts follow the officer's work: asked again on each compliance page
        if (this.compliance.access().showMenu && placeOf((event as NavigationEnd).urlAfterRedirects)) {
          this.refreshCounts();
        }
      });
    if (this.configurationWizardService.showSideNav && this.logo) {
      setTimeout(() => this.popoverService.open(this.templateLogo, this.logo.nativeElement, 'bottom', true, {}), 200);
    }
  }

  private refreshCounts() {
    this.compliance.loadToday().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  /**
   * Next Step (Breadcrumbs) Configuration Wizard.
   */
  nextStep() {
    this.configurationWizardService.showSideNav = false;
    this.configurationWizardService.showBreadcrumbs = true;
    this.reloadHome();
  }

  /**
   * Previous Step (Toolbar) Configuration Wizard.
   */
  previousStep() {
    this.configurationWizardService.showSideNav = false;
    this.configurationWizardService.showToolbarAdmin = true;
    this.reloadHome();
  }

  private reloadHome() {
    this.router.routeReuseStrategy.shouldReuseRoute = () => false;
    this.router.onSameUrlNavigation = 'reload';
    this.router.navigate(['/home']);
  }
}
