/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, Validators } from '@angular/forms';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { ErrorStateMatcher } from '@angular/material/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatProgressBar } from '@angular/material/progress-bar';
import { Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { catchError, debounceTime, of, switchMap } from 'rxjs';
import { AuthenticationService } from 'app/core/authentication/authentication.service';
import { Dates } from 'app/core/utils/dates';
import { grouped } from 'app/coop-dashboard/coop-format';
import { eligibilityReason } from 'app/loans/loan-eligibility/eligibility-reason';
import {
  COLLATERAL_KINDS,
  CollateralKind,
  LoanEligibilityCheckResponse
} from 'app/loans/loan-eligibility/loan-eligibility.models';
import { LoanEligibilityService } from 'app/loans/loan-eligibility/loan-eligibility.service';
import { SettingsService } from 'app/settings/settings.service';
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';
import { LendingPolicy, LendingPolicyService } from '../../policy/lending-policy.service';
import {
  Applicant,
  ApplyService,
  apiReason,
  buildApplication,
  fullFormReason,
  papersFor,
  repaymentsFor,
  securitiesOf
} from '../apply.service';
import { AmountRange, amountRange, outsideRange, rangeWords, refusedRange } from '../amount-range';
import { businessDay } from 'app/core/bs-calendar/business-day';
import { GroupedAmountDirective } from '../grouped-amount.directive';

/** Collateral kinds that need a value typed in (a deposit's is read from the member's accounts when left empty). */
const VALUED: CollateralKind[] = [
  'LAND_CITY',
  'LAND_ELSEWHERE',
  'GOLD_SILVER',
  'OTHER'
];

/**
 * The apply panel of Loan management › New loan (fineract-dbug #352, ADR-0067): a product, amount, term, purpose and
 * security; as they are typed, how much may be lent, the payment from Fineract's schedule and the papers to bring.
 * Save is Fineract's own `POST /loans` with the product's defaults for the rest; the dialog closes with the loan id.
 */
@Component({
  selector: 'mifosx-apply-panel',
  templateUrl: './apply-panel.component.html',
  styleUrls: ['./apply-panel.component.scss'],
  imports: [
    ...STANDALONE_SHARED_IMPORTS,
    MatDialogModule,
    MatButtonToggleGroup,
    MatButtonToggle,
    MatProgressBar,
    GroupedAmountDirective
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ApplyPanelComponent implements OnInit {
  readonly member = inject<Applicant>(MAT_DIALOG_DATA);
  private ref = inject(MatDialogRef<ApplyPanelComponent, number>);
  private apply = inject(ApplyService);
  private eligibility = inject(LoanEligibilityService);
  private policies = inject(LendingPolicyService);
  private settings = inject(SettingsService);
  private dates = inject(Dates);
  private auth = inject(AuthenticationService);
  private translate = inject(TranslateService);
  private router = inject(Router);
  private fb = inject(FormBuilder);
  private destroyRef = inject(DestroyRef);

  /** Amount turns red while it is typed outside the product's range, not only once left (on a phone the reason is below). */
  readonly rangeAtOnce: ErrorStateMatcher = {
    isErrorState: (c: AbstractControl | null) => !!c && c.invalid && (c.touched || c.hasError('range'))
  };
  readonly collateralKinds = COLLATERAL_KINDS;
  readonly grouped = grouped;

  readonly form = this.fb.group({
    productId: [
      null as number | null,
      Validators.required
    ],
    principal: [
      null as number | null,
      [
        Validators.required,
        Validators.min(1),
        // Outside the product's range Fineract refuses the schedule (#506), so it is not asked.
        (c: AbstractControl) => (outsideRange(c.value, amountRange(this.template?.())) ? { range: true } : null)
      ]
    ],
    term: [
      null as number | null,
      [
        Validators.required,
        Validators.min(1)
      ]
    ],
    // Required while the policy enforces its limits: approval then refuses a loan with no purpose (ADR-0066).
    purposeId: [
      null as number | null,
      (c: AbstractControl) => (this.policy?.()?.limits?.enforced && c.value == null ? { required: true } : null)
    ],
    collateral: ['NONE' as CollateralKind],
    collateralValue: [null as number | null],
    guarantors: [0]
  });

  readonly products = signal<{ id: number; name: string }[]>([]);
  readonly template = signal<any>(null);
  readonly policy = signal<LendingPolicy | null>(null);
  readonly check = signal<LoanEligibilityCheckResponse | null>(null);
  /** The first installment of Fineract's schedule; null until one is worked out. */
  readonly payment = signal<number | null>(null);
  /** Why Fineract could not work the schedule out ('' when it gave no reason); null while nothing is wrong. */
  readonly paymentError = signal<string | null>(null);
  /** Why the last save was refused, shown in the panel (a global alert would sit on top of its title). */
  readonly saveError = signal<string | null>(null);
  readonly loading = signal(true);
  readonly saving = signal(false);
  /** Bumped on every form change so the computed values below re-read the form. */
  private readonly changed = signal(0);

  readonly fullForm = computed(() => fullFormReason(this.template()));
  /** Fineract's repayment unit of the product: 0 days, 1 weeks, 2 months, 3 years. */
  readonly unit = computed(() => this.template()?.repaymentFrequencyType?.id ?? 2);
  readonly purposeRequired = computed(() => !!this.policy()?.limits?.enforced);
  readonly papers = computed(() => {
    this.changed();
    const v = this.form.getRawValue();
    return papersFor(this.policy()?.documents ?? [], securitiesOf(v.collateral, v.guarantors ?? 0)).map((d) =>
      this.docLabel(d.code, d.label)
    );
  });
  /** The product's amount range, in words, while the typed amount is outside it; null while it fits. */
  readonly amountOutside = computed(() => {
    this.changed();
    const range = outsideRange(this.form.getRawValue().principal, amountRange(this.template()));
    return range ? this.rangeText(range) : null;
  });
  readonly maxAmount = computed(() => this.check()?.result.maxAmount ?? null);
  /** The refused rules of the eligibility check, in the user's language. */
  readonly refusals = computed(() =>
    (this.check()?.result.rules ?? [])
      .filter((r) => r.outcome === 'FAIL')
      .map((r) => eligibilityReason(r, (k, p) => this.translate.instant(k, p)))
  );

  ngOnInit(): void {
    this.apply.template(this.member.clientId).subscribe({
      next: (t) => {
        this.products.set(t.productOptions ?? []);
        this.loading.set(false);
      },
      error: () => this.loading.set(false)
    });
    // Without READ_LOANFILE the policy is not readable: no papers list, and purpose stays optional.
    this.policies
      .get()
      .pipe(catchError(() => of(null)))
      .subscribe((view) => {
        this.policy.set(view?.policy ?? null);
        this.form.controls.purposeId.updateValueAndValidity();
      });

    this.form.controls.productId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((id) => id && this.chooseProduct(id));
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.changed.update((n) => n + 1);
      this.payment.set(null);
      this.paymentError.set(null);
      this.saveError.set(null);
    });

    this.form.valueChanges
      .pipe(
        debounceTime(400),
        switchMap(() => {
          const v = this.form.getRawValue();
          return this.eligibility
            .check(
              {
                clientId: this.member.clientId,
                amount: v.principal > 0 ? v.principal : null,
                collateral: v.collateral,
                collateralValue: VALUED.includes(v.collateral) || v.collateral === 'DEPOSIT' ? v.collateralValue : null,
                guarantors: v.collateral === 'NONE' ? v.guarantors : null
              },
              true
            )
            .pipe(catchError(() => of(null)));
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((check) => this.check.set(check));

    this.form.valueChanges
      .pipe(
        debounceTime(400),
        switchMap(() => {
          const body = this.application();
          return body
            ? this.apply.schedule(body).pipe(catchError((e) => of({ failed: this.reason(e) ?? '' })))
            : of(null);
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((schedule) => {
        this.payment.set(schedule?.periods?.find((p: any) => p.period)?.totalDueForPeriod ?? null);
        this.paymentError.set(schedule && 'failed' in schedule ? schedule.failed : null);
      });
  }

  private chooseProduct(productId: number): void {
    this.template.set(null);
    this.apply.template(this.member.clientId, productId).subscribe((t) => {
      this.template.set(t);
      this.form.patchValue({
        principal: t.principal ?? null,
        term: (t.numberOfRepayments ?? 0) * (t.repaymentEvery || 1) || null
      });
    });
  }

  needsValue(kind: CollateralKind): boolean {
    return VALUED.includes(kind);
  }

  /** The term does not divide into the product's repayments (a 3-monthly product and 25 months). */
  get termMismatch(): boolean {
    const term = this.form.value.term;
    return !!term && !!this.template() && repaymentsFor(term, this.template().repaymentEvery) == null;
  }

  /** The `POST /loans` body, or null while the panel is incomplete. */
  private application(): Record<string, unknown> | null {
    const t = this.template();
    const v = this.form.getRawValue();
    if (!t || this.fullForm() || this.form.invalid || this.termMismatch) {
      return null;
    }
    const dateFormat = this.settings.dateFormat;
    return buildApplication(
      t,
      {
        clientId: this.member.clientId,
        productId: v.productId,
        principal: v.principal,
        term: v.term,
        purposeId: v.purposeId
      },
      this.auth.getCredentials()?.staffId,
      // fineract-dbug#481: the stored business date only while that setting is on; a stale one sent 5 Sep 2026
      this.dates.formatDate(businessDay(this.settings).toDate(), dateFormat),
      this.settings.language.code,
      dateFormat
    );
  }

  save(): void {
    const body = this.application();
    if (!body) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.saveError.set(null);
    this.apply.create(body).subscribe({
      next: (loanId) => this.ref.close(loanId),
      error: (e) => {
        this.saving.set(false);
        this.saveError.set(this.reason(e) ?? this.translate.instant('lending.apply.saveFailed'));
      }
    });
  }

  openFullForm(): void {
    this.ref.close();
    this.router.navigate([
      '/members',
      this.member.clientId,
      'loans-accounts',
      'create'
    ]);
  }

  /** Fineract's reason for a refusal; an out-of-range amount in our own words, as its text reads 2.11E+7 (#506). */
  private reason(error: any): string | null {
    const range = refusedRange(error);
    return range ? this.rangeText(range) : apiReason(error);
  }

  private rangeText(range: AmountRange): string {
    return rangeWords(range, (key, params) => this.translate.instant(key, params));
  }

  private docLabel(code: string, label: string): string {
    const key = `lending.documents.${code}`;
    const text = this.translate.instant(key);
    return text && text !== key ? text : label;
  }
}
