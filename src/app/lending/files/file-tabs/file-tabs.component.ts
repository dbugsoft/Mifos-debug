/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatTabLink, MatTabNav, MatTabNavPanel } from '@angular/material/tabs';
import { RouterLinkActive } from '@angular/router';
import { grouped } from 'app/coop-dashboard/coop-format';
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';
import { injectHasPermission } from '../../permissions';
import { LoanFile } from '../loan-file.service';

/**
 * The tabs of one loan's file (Documents, Appraisal, Approval, Demand). Given the file, it also shows who and what the loan
 * is, for the tabs that have no header of their own.
 */
@Component({
  selector: 'mifosx-file-tabs',
  template: `
    @if (file(); as f) {
      <header class="loan-head">
        <div class="identity">
          <span class="avatar" aria-hidden="true">{{ initials(f.clientName) }}</span>
          <div class="name-row">
            <h2>
              <a [routerLink]="['/members', f.clientId]">{{ f.clientName }}</a>
            </h2>
            <span class="chip" [attr.data-tone]="tone(f.stage)">{{ 'lending.stage.' + f.stage | translate }}</span>
          </div>
        </div>
        <dl class="meta">
          <div>
            <dt>{{ 'lending.work.Loan no' | translate }}</dt>
            <dd>{{ f.accountNo }}</dd>
          </div>
          <div>
            <dt>{{ 'lending.work.Product' | translate }}</dt>
            <dd>{{ f.product }}</dd>
          </div>
          <div>
            <dt>{{ 'lending.work.Amount' | translate }}</dt>
            <dd>{{ amount(f.amount) }}</dd>
          </div>
          <div>
            <dt>{{ 'lending.work.Office' | translate }}</dt>
            <dd>{{ f.officeName }}</dd>
          </div>
          <div>
            <dt>{{ 'lending.work.Officer' | translate }}</dt>
            <dd>{{ f.officerName ?? '—' }}</dd>
          </div>
        </dl>
      </header>
    }
    <nav mat-tab-nav-bar [tabPanel]="panel">
      @for (t of tabs; track t.path) {
        <a
          mat-tab-link
          [routerLink]="link(t.path)"
          routerLinkActive
          #rla="routerLinkActive"
          [routerLinkActiveOptions]="{ exact: true }"
          [active]="rla.isActive"
        >
          {{ t.label | translate }}
        </a>
      }
    </nav>
    <mat-tab-nav-panel #panel></mat-tab-nav-panel>
  `,
  styles: `
    :host {
      display: block;
      margin-bottom: 16px;
    }

    /*
     * Who and what the loan is: a card above the tabs. The member and the stage on top; under a thin line, the
     * loan's facts in equal columns across the whole card.
     */
    .loan-head {
      margin-bottom: 16px;
      padding: 16px 24px;
      border: 1px solid var(--dk-border, #e2e8f0);
      border-radius: 12px;
      background: var(--dk-surface, #fff);
    }

    .identity {
      display: flex;
      align-items: center;
      gap: 16px;
    }

    .avatar {
      display: inline-flex;
      flex: none;
      align-items: center;
      justify-content: center;
      width: 48px;
      height: 48px;
      border-radius: 50%;
      color: var(--dk-primary, #2460b9);
      background: var(--dk-primary-soft, #e8f0fb);
      font-size: 1.125rem;
      font-weight: 600;
    }

    .name-row {
      display: flex;
      flex: 1;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 12px;
      min-width: 0;

      h2 {
        min-width: 0;
        margin: 0;
        font-size: 1.25rem;
        font-weight: 600;
        line-height: 1.3;
        overflow-wrap: anywhere;
      }

      a {
        color: var(--dk-text, #1f2933);
        text-decoration: none;

        &:hover,
        &:focus-visible {
          color: var(--dk-primary, #2460b9);
          text-decoration: underline;
        }
      }
    }

    /* Five equal columns on a wide screen, each after the first set off by a thin line. */
    .meta {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 16px 0;
      margin: 16px 0 0;
      padding-top: 16px;
      border-top: 1px solid var(--dk-border, #e2e8f0);

      > div {
        min-width: 0;
        padding: 0 24px;
        border-left: 1px solid var(--dk-border, #e2e8f0);

        &:first-child {
          padding-left: 0;
          border-left: none;
        }
      }

      dt {
        margin-bottom: 4px;
        color: var(--mat-sys-on-surface-variant);
        font-size: 0.75rem;
        letter-spacing: 0.02em;
        text-transform: uppercase;
      }

      dd {
        margin: 0;
        color: var(--dk-text, #1f2933);
        font-size: 0.9375rem;
        font-weight: 600;
        overflow-wrap: anywhere;
      }
    }

    /* A tablet: three columns, no lines between them. */
    @media (width <= 1024px) {
      .meta {
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 16px 24px;

        > div {
          padding: 0;
          border-left: none;
        }
      }
    }

    /* A phone: a smaller card and avatar, the facts two to a row. */
    @media (width <= 600px) {
      .loan-head {
        padding: 16px;
      }

      .identity {
        gap: 12px;
      }

      .avatar {
        width: 40px;
        height: 40px;
        font-size: 1rem;
      }

      .name-row h2 {
        font-size: 1.125rem;
      }

      .meta {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 16px;
      }
    }

    .chip {
      padding: 0 12px;
      border-radius: 12px;
      white-space: nowrap;
      font-size: 0.75rem;
      font-weight: 600;
      line-height: 20px;
      /* Before payout: still being worked on. */
      color: var(--dk-primary, #2460b9);
      background: var(--dk-primary-soft, #e8f0fb);

      &[data-tone='good'] {
        color: var(--dk-success, #1b6b2a);
        background: var(--dk-success-soft, #e3f3e6);
      }

      &[data-tone='done'] {
        color: var(--dk-text-2, #3f4448);
        background: var(--dk-surface-2, #eceff1);
      }

      &[data-tone='bad'] {
        color: var(--dk-danger, #b3261e);
        background: var(--dk-danger-soft, #fbe9e7);
      }
    }
  `,
  imports: [
    ...STANDALONE_SHARED_IMPORTS,
    MatTabNav,
    MatTabLink,
    MatTabNavPanel,
    RouterLinkActive
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FileTabsComponent {
  readonly loanId = input.required<number | string>();
  readonly file = input<LoanFile | null>(null);

  private hasPermission = injectHasPermission();

  readonly tabs = [
    { path: [] as string[], label: 'lending.file.Documents' },
    { path: ['appraisal'], label: 'lending.tabs.Appraisal' },
    { path: ['approval'], label: 'lending.tabs.Approval' },
    // Collection (#476): only for those who may read a loan's demand
    ...(this.hasPermission('READ_LOANDEMAND') || this.hasPermission('UPDATE_LOANDEMAND')
      ? [{ path: ['demand'], label: 'lending.tabs.Demand' }]
      : [])
  ];

  /** Up to two letters of the member's name for the avatar: "Bal Bahadur KC" → "BK". */
  initials(name: string): string {
    const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
    return words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0]?.slice(0, 2) ?? '');
  }

  amount(value: number | null): string {
    return grouped(value);
  }

  /** The stage chip's colour: approved or running green, finished grey, written off or rejected red, else blue. */
  tone(stage: string): 'good' | 'done' | 'bad' | null {
    switch (stage) {
      case 'APPROVED':
      case 'ACTIVE':
        return 'good';
      case 'CLOSED':
      case 'WITHDRAWN':
        return 'done';
      case 'WRITTEN_OFF':
      case 'REJECTED':
        return 'bad';
      default:
        return null;
    }
  }

  link(path: string[]): (string | number)[] {
    return [
      '/lending/files',
      this.loanId(),
      ...path
    ];
  }
}
