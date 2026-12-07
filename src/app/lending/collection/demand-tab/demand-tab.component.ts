/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { MatProgressBar } from '@angular/material/progress-bar';
import { ActivatedRoute } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { grouped } from 'app/coop-dashboard/coop-format';
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';
import { FileTabsComponent } from '../../files/file-tabs/file-tabs.component';
import { LoanFile, LoanFileService } from '../../files/loan-file.service';
import { injectHasPermission } from '../../permissions';
import { DemandDialogComponent, DemandDialogData, DemandDialogResult } from '../demand-dialog/demand-dialog.component';
import { Demand, DemandEvent, DemandService, NOT_ACTIVE, stepLabel } from '../demand.service';

/** Fineract's loan status for an active (paid out, not closed) loan: the only one that takes new demand rows. */
const ACTIVE = 300;

/**
 * A loan's Demand tab (fineract-dbug #476, part of #354): the policy's steps as a line, each done in this spell (with
 * its date) or not, the history underneath, and recording a step or a promise to pay. Every write answers the loan's
 * demand again.
 */
@Component({
  selector: 'mifosx-demand-tab',
  templateUrl: './demand-tab.component.html',
  styleUrls: ['./demand-tab.component.scss'],
  imports: [
    ...STANDALONE_SHARED_IMPORTS,
    MatIcon,
    MatProgressBar,
    FileTabsComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DemandTabComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private demands = inject(DemandService);
  private files = inject(LoanFileService);
  private dialog = inject(MatDialog);
  private translate = inject(TranslateService);
  private destroyRef = inject(DestroyRef);
  private hasPermission = injectHasPermission();

  readonly loanId = this.route.snapshot.paramMap.get('loanId');
  readonly demand = signal<Demand | null>(null);
  readonly file = signal<LoanFile | null>(null);
  readonly loading = signal(false);
  /** Why the demand could not be shown: the loan is outside the user's offices (or does not exist), or anything else. */
  readonly failure = signal<'notFound' | 'couldNotLoad' | null>(null);
  /** The backend refused a new row: the loan is closed, written off or not paid out yet. */
  private readonly refusedAsNotActive = signal(false);

  readonly notActive = computed(() => {
    const status = this.file()?.status;
    return this.refusedAsNotActive() || (status != null && status !== ACTIVE);
  });

  readonly mayRecord = computed(() => this.hasPermission('UPDATE_LOANDEMAND') && !this.notActive());

  ngOnInit(): void {
    this.loading.set(true);
    this.demands
      .get(this.loanId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => {
          this.demand.set(d);
          this.loading.set(false);
        },
        error: (e: HttpErrorResponse) => {
          this.failure.set(e?.status === 404 ? 'notFound' : 'couldNotLoad');
          this.loading.set(false);
        }
      });
    this.files
      .get(this.loanId, true)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (f) => this.file.set(f), error: () => undefined });
  }

  record(kind: 'step' | 'promise'): void {
    const d = this.demand();
    if (!d) {
      return;
    }
    this.dialog
      .open<DemandDialogComponent, DemandDialogData, DemandDialogResult>(DemandDialogComponent, {
        width: '560px',
        maxWidth: '95vw',
        data: { loanId: d.loanId, kind, steps: d.steps, stepDue: d.stepDue, overdueAmount: d.overdueAmount }
      })
      .afterClosed()
      .subscribe((result) => {
        if (result === NOT_ACTIVE) {
          this.refusedAsNotActive.set(true);
        } else if (result) {
          this.demand.set(result);
        }
      });
  }

  label(code: string | null): string {
    return stepLabel(this.translate, code, this.demand()?.steps ?? []);
  }

  /** A history row's icon, by what it records. */
  icon(e: DemandEvent): string {
    return { STEP: 'task_alt', PROMISE: 'handshake', NOTE: 'sticky_note_2', VOID: 'block' }[e.kind] ?? 'circle';
  }

  /** A history row's headline: the step done, or what was promised. */
  title(e: DemandEvent): string {
    switch (e.kind) {
      case 'STEP':
        return this.label(e.step);
      case 'PROMISE':
        return this.translate.instant('lending.demand.promiseTitle', {
          amount: this.amount(e.promiseAmount),
          date: this.date(e.promiseDate)
        });
      default:
        return '';
    }
  }

  /** A step's details, each with its label: how it was done and the dispatch no. */
  facts(e: DemandEvent): { label: string; value: string }[] {
    if (e.kind !== 'STEP') {
      return [];
    }
    const list: { label: string; value: string }[] = [];
    if (e.channel) {
      list.push({ label: 'lending.demand.How', value: this.translate.instant(`lending.demand.channel.${e.channel}`) });
    }
    if (e.reference) {
      list.push({ label: 'lending.demand.Dispatch no', value: e.reference });
    }
    return list;
  }

  amount(value: number | null): string {
    return grouped(value);
  }

  date(value: string | null): string {
    return this.files.bsDate(value);
  }
}
