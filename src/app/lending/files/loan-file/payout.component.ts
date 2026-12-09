/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  OnInit,
  inject,
  input,
  output,
  signal,
  viewChild
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, Validators } from '@angular/forms';
import { ClientsService } from 'app/clients/clients.service';
import { Dates } from 'app/core/utils/dates';
import { LoansService } from 'app/loans/loans.service';
import { SettingsService } from 'app/settings/settings.service';
import { forkJoin } from 'rxjs';
import { LoanFile } from '../loan-file.service';
import { LoanAutoDebitComponent } from './auto-debit.component';
import { AutoDebitService } from './auto-debit.service';
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';
import { NepaliDateInputComponent } from 'app/shared/nepali-date-input/nepali-date-input.component';
import { grouped } from 'app/coop-dashboard/coop-format';

interface SavingsOption {
  id: number;
  accountNo: string;
  productName: string;
}

/**
 * The Pay out step of an approved loan (fineract-dbug #440): Fineract's `disburseToSavings` pays the loan into the
 * member's own active savings account that the loan is linked to. A refusal (for example #330's payout checks) shows the
 * server's own sentence through the app's error alert; nothing is reworded here.
 */
@Component({
  selector: 'mifosx-loan-payout',
  imports: [
    ...STANDALONE_SHARED_IMPORTS,
    NepaliDateInputComponent,
    LoanAutoDebitComponent
  ],
  template: `
    <mat-card class="section" *mifosxHasPermission="'DISBURSETOSAVINGS_LOAN'">
      <mat-card-content>
        <h3>{{ 'lending.payout.Pay out' | translate }}</h3>
        @if (!loaded()) {
          <p class="hint">{{ 'lending.payout.Loading' | translate }}</p>
        } @else if (blocked()) {
          <p class="hint">{{ 'lending.payout.' + blocked() | translate }}</p>
        } @else {
          <p>
            {{ 'lending.payout.Amount to pay out' | translate }}: <strong>{{ grouped(amount()) }}</strong>
          </p>
          <form [formGroup]="form" (ngSubmit)="submit()">
            <p>
              {{ 'lending.payout.Savings account' | translate }}:
              <strong>{{ linked()?.accountNo }} — {{ linked()?.productName }}</strong> <br /><span class="hint">{{
                'lending.payout.Linked hint' | translate
              }}</span>
            </p>
            <mifosx-nepali-date-input
              label="{{ 'lending.payout.Pay out date' | translate }}"
              formControlName="date"
              [maxDate]="today"
            />
            <mifosx-loan-auto-debit
              [loanId]="loanId()"
              [clientId]="clientId()"
              (fileChanged)="fileChanged.emit($event)"
            />
            <div class="file-actions">
              <button
                mat-raised-button
                color="primary"
                type="submit"
                [disabled]="busy() || amount() <= 0 || autoDebit()?.waitsForRequest()"
              >
                {{ 'lending.payout.Pay out' | translate }}
              </button>
            </div>
          </form>
        }
      </mat-card-content>
    </mat-card>
  `,
  styles: [
    `
      .section {
        margin-bottom: 16px;
      }
      .hint {
        color: var(--mat-sys-on-surface-variant);
      }
      .file-actions {
        margin-top: 16px;
      }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LoanPayoutComponent implements OnInit {
  private clients = inject(ClientsService);
  private loans = inject(LoansService);
  private settings = inject(SettingsService);
  private dates = inject(Dates);
  private fb = inject(FormBuilder);
  private destroyRef = inject(DestroyRef);
  private autoDebits = inject(AutoDebitService);

  readonly loanId = input.required<number>();
  readonly clientId = input.required<number>();
  /** The file is read again after a payout. */
  readonly paidOut = output<void>();
  readonly fileChanged = output<LoanFile>();
  readonly autoDebit = viewChild(LoanAutoDebitComponent);

  readonly accounts = signal<SavingsOption[]>([]);
  readonly amount = signal(0);
  /** The savings account the loan is linked to: the only one Fineract pays a loan out into. */
  readonly linkedId = signal<number | null>(null);
  readonly linked = computed(() => this.accounts().find((a) => a.id === this.linkedId()));
  readonly loaded = signal(false);
  readonly failed = signal(false);
  /** Why the loan cannot be paid out from here, as a translation key; empty when it can. */
  readonly blocked = computed(() => {
    if (this.failed()) return 'Could not load';
    if (!this.accounts().length) return 'No account';
    if (this.linkedId() === null) return 'No link';
    return this.linked() ? '' : 'Link not active';
  });
  readonly busy = signal(false);
  /** Today as the server counts it: the business date, or the computer date when none is set. */
  readonly today = this.settings.businessDate ?? new Date();
  readonly grouped = grouped;

  readonly form = this.fb.group({
    date: [
      this.today,
      Validators.required
    ]
  });

  ngOnInit(): void {
    // Read together, so no message shows before all three answers are in.
    forkJoin({
      accounts: this.clients.getClientAccountData(String(this.clientId())),
      loan: this.loans.getLoanAccountAssociationDetails(String(this.loanId())),
      // The amount Fineract will pay out is the approved one, from the payout template.
      template: this.loans.getLoanActionTemplate(String(this.loanId()), 'disbursetosavings')
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ accounts, loan, template }: any) => {
          const active = ((accounts?.savingsAccounts as any[]) ?? []).filter((a) => a.status?.active);
          this.accounts.set(active.map((a) => ({ id: a.id, accountNo: a.accountNo, productName: a.productName })));
          this.linkedId.set(loan?.linkedAccount?.id ?? null);
          this.amount.set(template?.amount ?? template?.approvedPrincipal ?? 0);
          this.loaded.set(true);
        },
        error: () => {
          this.failed.set(true);
          this.loaded.set(true);
        }
      });
  }

  submit(): void {
    if (this.busy() || this.amount() <= 0 || this.autoDebit()?.waitsForRequest()) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { date } = this.form.getRawValue();
    const dateFormat = this.settings.dateFormat;
    // Read before the payout: the card goes away once the loan is paid out.
    const collect = this.autoDebit()?.wanted() ?? false;
    this.busy.set(true);
    // Fineract takes no target account here (it refuses `linkAccountId`): it pays into the loan's linked account.
    this.loans
      .loanActionButtons(this.loanId(), 'disbursetosavings', {
        actualDisbursementDate: this.dates.formatDate(date, dateFormat),
        transactionAmount: this.amount(),
        dateFormat,
        locale: this.settings.language.code
      })
      .subscribe({
        next: () => (collect ? this.switchOnThenDone() : this.done()),
        error: () => this.busy.set(false)
      });
  }

  /** The payout stands whatever auto-debit answers; if it is refused the loan file offers it again. */
  private switchOnThenDone(): void {
    this.autoDebits
      .switchOn(this.loanId(), this.linkedId()!)
      .subscribe({ next: () => this.done(), error: () => this.done() });
  }

  private done(): void {
    this.busy.set(false);
    this.paidOut.emit();
  }
}
