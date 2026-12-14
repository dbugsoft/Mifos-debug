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
import { FormGroup } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Observable } from 'rxjs';
import { FormDialogComponent } from 'app/shared/form-dialog/form-dialog.component';
import { InputBase } from 'app/shared/form-dialog/formfield/model/input-base';
import { TranslateService } from '@ngx-translate/core';
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';
import { FileTabsComponent } from '../../files/file-tabs/file-tabs.component';
import { LoanFile, LoanFileService } from '../../files/loan-file.service';
import { injectHasPermission } from '../../permissions';
import { DemandDialogComponent, DemandDialogData, DemandDialogResult } from '../demand-dialog/demand-dialog.component';
import {
  Demand,
  DemandEvent,
  DemandService,
  NOT_ACTIVE,
  errorCode,
  historyRows,
  stepLabel,
  takesNewRows
} from '../demand.service';

/** Amounts with their paisa, in lakh grouping: 6,03,369.5 and 6,03,369.25; whole amounts without ".00". */
const AMOUNT = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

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

  readonly notActive = computed(() => this.refusedAsNotActive() || !takesNewRows(this.file()?.status));

  readonly mayRecord = computed(() => this.hasPermission('UPDATE_LOANDEMAND') && !this.notActive());
  readonly history = computed(() => historyRows(this.demand()?.events ?? []));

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
        width: '720px',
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

  /** Mifos's own screens where staff move the money: the member's accounts, the loan's guarantors, its collateral. */
  memberLink(d: Demand): (string | number)[] {
    return [
      '/members',
      d.clientId,
      'general'
    ];
  }

  /** The guarantors are one of the loan's actions in Mifos, as Approve is (see the Approval tab). */
  guarantorsLink(d: Demand): (string | number)[] {
    return [
      '/members',
      d.clientId,
      'loans-accounts',
      d.loanId,
      'actions',
      'View Guarantors'
    ];
  }

  collateralLink(d: Demand): (string | number)[] {
    return [
      '/members',
      d.clientId,
      'loans-accounts',
      d.loanId,
      'loan-collateral'
    ];
  }

  /** Adds a note to the history (a visit, a call that did not count as a step). */
  addNote(): void {
    this.askText('lending.demand.Add note', 'lending.demand.Note', 'Add').subscribe((note) =>
      this.write(this.demands.addNote(this.demand().loanId, note))
    );
  }

  /** Voids a row with a reason; the row stays, struck through, with who voided it, when and why. */
  voidRow(e: DemandEvent): void {
    this.askText('lending.demand.Void row', 'lending.demand.Reason', 'Submit').subscribe((reason) =>
      this.write(this.demands.voidEvent(this.demand().loanId, e.id, reason))
    );
  }

  /**
   * One text the user must give, through Mifos's own form dialog; emits only a non-empty text.
   * `button` is a Mifos `labels.buttons` key: the dialog adds that prefix and translates it itself.
   */
  private askText(title: string, label: string, button: 'Add' | 'Submit'): Observable<string> {
    const text = new InputBase({
      controlName: 'text',
      label: this.translate.instant(label),
      value: '',
      type: 'text',
      required: true,
      order: 1
    });
    return new Observable<string>((out) => {
      this.dialog
        .open(FormDialogComponent, {
          data: {
            title: this.translate.instant(title),
            layout: { addButtonText: button },
            formfields: [text]
          }
        })
        .afterClosed()
        .subscribe((response: { data?: FormGroup }) => {
          const value = (response?.data?.value?.text ?? '').trim();
          if (value) {
            out.next(value);
          }
          out.complete();
        });
    });
  }

  /** A write answers the loan's demand; a loan that stopped being active hides the buttons. */
  private write(call: Observable<Demand>): void {
    call.subscribe({
      next: (d) => this.demand.set(d),
      error: (e) => {
        if (errorCode(e) === NOT_ACTIVE) {
          this.refusedAsNotActive.set(true);
        }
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
    return value == null ? '–' : AMOUNT.format(value);
  }

  date(value: string | null): string {
    return this.files.bsDate(value);
  }
}
