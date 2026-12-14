/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatTabLink, MatTabNav, MatTabNavPanel } from '@angular/material/tabs';
import { ActivatedRoute, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { map } from 'rxjs';
import { AuthenticationService } from 'app/core/authentication/authentication.service';
import { ComplianceService } from '../compliance.service';
import { CompliancePlace, TodayKind } from '../compliance.models';
import { COMPLIANCE_PLACES, PlaceTab } from '../compliance-places';
import { WorkingAsComponent } from '../officer/working-as.component';

/**
 * One place of the Compliance menu (fineract-dbug ADR 0060): its pages as tabs above the page, so everything the
 * officer does for one job is one click apart. A place with one page shows no tabs.
 */
@Component({
  selector: 'mifosx-compliance-place',
  template: `
    <mifosx-working-as></mifosx-working-as>
    @if (tabs().length > 1) {
      <!-- Tabs sized to their labels, left-aligned under a line, so they read as tabs (#529, #517). -->
      <nav
        mat-tab-nav-bar
        mat-stretch-tabs="false"
        mat-align-tabs="start"
        class="place-tabs"
      <nav
        mat-tab-nav-bar
        class="place-tabs"
        mat-stretch-tabs="false"
        [tabPanel]="panel"
        [attr.aria-label]="label() | translate"
      >
        @for (tab of tabs(); track tab.label) {
          <a
            mat-tab-link
            [routerLink]="tab.path"
            routerLinkActive
            #active="routerLinkActive"
            [active]="active.isActive"
          >
            {{ tab.label | translate }}
            @if (badge(tab); as b) {
              <span class="count" [class]="b.tone">{{ b.value }}</span>
            }
          </a>
        }
      </nav>
    }
    <mat-tab-nav-panel #panel class="place-panel">
      @if (closed()) {
        <p class="closed">{{ 'compliance.notOpenToRole' | translate }}</p>
      } @else {
        <router-outlet></router-outlet>
      }
    </mat-tab-nav-panel>
  `,
  styles: [
    `
      /* Lined up with the page below (the compliance page's width), with a visible line under the tabs. */
      .place-tabs {
        width: 90%;
        max-width: 84rem;
        margin: 0 auto;
        --mat-tab-divider-color: var(--dk-border-strong, #c5cdd9);
        --mat-tab-divider-height: 1px;
        --mat-tab-active-indicator-height: 3px;
        --mat-tab-active-indicator-color: var(--dk-primary, #2460b9);
        --mat-tab-active-focus-indicator-color: var(--dk-primary, #2460b9);
        --mat-tab-active-hover-indicator-color: var(--dk-primary, #2460b9);
        --mat-tab-active-label-text-color: var(--dk-primary, #2460b9);
        --mat-tab-active-focus-label-text-color: var(--dk-primary, #2460b9);
        --mat-tab-active-hover-label-text-color: var(--dk-primary, #2460b9);
        /* the other tabs in normal text, not faded, so they look clickable without a hover */
        --mat-tab-inactive-label-text-color: var(--dk-text, #1d2433);
        --mat-tab-inactive-focus-label-text-color: var(--dk-text, #1d2433);
        --mat-tab-inactive-hover-label-text-color: var(--dk-primary, #2460b9);
      }
      .place-tabs a.mdc-tab--active {
        --mat-tab-label-text-weight: 700;
      }
      /* space between the tabs and the page's first row (#517) */
      .place-panel {
        display: block;
        padding-top: 20px;
        margin: 0 auto 24px;
      }
      @media (width <= 768px) {
        .place-tabs {
          width: auto;
          margin: 0 16px;
          margin: 0 16px 24px;
        }
      }
      .closed {
        margin: 24px 16px;
        color: var(--mat-sys-on-surface-variant);
      }
      .count {
        margin-left: 6px;
        padding: 0 6px;
        border-radius: 9px;
        background: var(--dk-fill, #e4e9f2);
        color: var(--dk-text, #1d2433);
        font-size: 0.6875rem;
        font-weight: 700;
        line-height: 17px;
        font-variant-numeric: tabular-nums;
      }
      .count.bad {
        background: var(--dk-danger, #d84a3f);
        color: #fff;
      }
      .count.warn {
        background: var(--dk-warning-soft, #fff0d1);
        color: var(--dk-warning, #7a4a00);
      }
    `
  ],
  imports: [
    MatTabNav,
    MatTabLink,
    MatTabNavPanel,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    TranslatePipe,
    WorkingAsComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CompliancePlaceComponent implements OnInit {
  private compliance = inject(ComplianceService);
  private authentication = inject(AuthenticationService);
  private place = toSignal(inject(ActivatedRoute).data.pipe(map((d) => d['place'] as CompliancePlace)));

  readonly label = computed(() => COMPLIANCE_PLACES[this.place() ?? 'REPORTS'].label);
  readonly tabs = computed(() => {
    // read so the tabs follow the access answer
    this.compliance.access();
    const place = this.place();
    return place ? COMPLIANCE_PLACES[place].tabs.filter((tab) => this.shows(tab)) : [];
  });
  /** Set once the access answer is in, so the page does not say "not open" while it is still asking. */
  private answered = toSignal(this.compliance.loadAccess());
  /**
   * A place none of whose pages the role may open (fineract-dbug#477): it says so, instead of loading a list the
   * server refuses and showing it as empty.
   */
  readonly closed = computed(() => !!this.answered() && this.tabs().length === 0);

  ngOnInit(): void {
    // the counts on Reports to FIU-Nepal's tabs; its pages renew them after each step
    if (this.place() === 'REPORTS' && this.compliance.can('READ_AMLCOMPLIANCE')) {
      this.compliance.loadReportSteps().subscribe();
    }
  }

  /** What waits behind a tab: red if any is late, amber if due within 3 days. */
  badge(tab: PlaceTab): { value: number; tone: string } | null {
    if (tab.today) {
      return this.todayBadge(tab.today);
    }
    const c = tab.count ? this.compliance.reportSteps()?.types[tab.count] : null;
    if (!c) {
      return null;
    }
    const value = c.toMake + c.needsFixing + c.ready;
    return value ? { value, tone: c.late ? 'count bad' : c.soon ? 'count warn' : 'count' } : null;
  }

  /**
   * A tab's share of the menu's count (#529), from the Today answer the menu already asked for. A line standing for
   * several members (risk reviews) counts them all. Left out while the answer holds only part of the list.
   */
  private todayBadge(kinds: TodayKind[]): { value: number; tone: string } | null {
    const today = this.compliance.todayAnswer();
    if (!today || today.more > 0) {
      return null;
    }
    const lines = today.items.filter((item) => kinds.includes(item.kind));
    const value = lines.reduce((sum, item) => sum + (item.count ?? 1), 0);
    const late = lines.some((item) => item.daysLeft !== null && item.daysLeft < 0);
    const soon = lines.some((item) => item.daysLeft !== null && item.daysLeft <= 3);
    return value ? { value, tone: late ? 'count bad' : soon ? 'count warn' : 'count' } : null;
  }

  private shows(tab: PlaceTab): boolean {
    if (tab.permission) {
      const held: string[] = this.authentication.getCredentials()?.permissions ?? [];
      return (
        held.includes('ALL_FUNCTIONS') ||
        held.includes(tab.permission) ||
        (tab.permission.startsWith('READ_') && held.includes('ALL_FUNCTIONS_READ'))
      );
    }
    return this.compliance.can(...(tab.compliance ?? COMPLIANCE_PLACES[this.place()!].compliance));
  }
}
