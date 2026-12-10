/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import moment from 'moment';
import { NepaliDateInputComponent } from 'app/shared/nepali-date-input/nepali-date-input.component';
import { SettingsService } from 'app/settings/settings.service';
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';
import { TranslateService } from '@ngx-translate/core';
import { Appraisal, AppraisalService, Valuation, refusalText } from '../appraisal.service';
import { businessDay } from 'app/core/bs-calendar/business-day';

export interface SecurityDialogData {
  loanId: number;
  valuation: Valuation;
  /** The property in words, for the dialog's title: owner and place. */
  property: string;
  kind: 'hold' | 'release' | 'insure';
  /** The day the loan was approved (AD, yyyy-MM-dd): a hold or mortgage cannot be dated before it. */
  approvedOn: string | null;
}

/**
 * Record what the land office and the insurer did for one property after approval (fineract-dbug #436): its hold or
 * mortgage (the kind the policy expects at the loan's amount), its release once the loan is finished, or its insurance
 * (a renewal replaces it). A refusal shows the backend's own sentence through the app's alert; the dialog stays open.
 */
@Component({
  selector: 'mifosx-security-dialog',
  templateUrl: './security-dialog.component.html',
  styleUrls: ['./security-dialog.component.scss'],
  imports: [
    ...STANDALONE_SHARED_IMPORTS,
    MatDialogModule,
    NepaliDateInputComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SecurityDialogComponent {
  readonly data = inject<SecurityDialogData>(MAT_DIALOG_DATA);
  private ref = inject(MatDialogRef<SecurityDialogComponent, Appraisal>);
  private fb = inject(FormBuilder);
  private appraisals = inject(AppraisalService);
  private translate = inject(TranslateService);

  /** The business date, as the backend checks the dates. */
  readonly today = businessDay(inject(SettingsService)).toDate();
  readonly tomorrow = moment(this.today).add(1, 'day').toDate();
  /** A release cannot be dated before the hold. */
  readonly heldOn = this.data.valuation.heldOn ? moment(this.data.valuation.heldOn).toDate() : null;
  readonly renewing = !!this.data.valuation.insurancePolicyNo;
  /** A hold or mortgage cannot be dated before the approval. */
  readonly approvedOn = this.data.approvedOn ? moment(this.data.approvedOn).toDate() : null;
  readonly busy = signal(false);
  /** Why the server refused the last save; shown in the dialog, which stays open so the clerk can correct it. */
  readonly refused = signal<string | null>(null);

  readonly holdForm = this.fb.group({
    reference: [
      '',
      [
        Validators.required,
        Validators.maxLength(100)
      ]
    ],
    heldOn: [
      this.today as Date | null,
      Validators.required
    ]
  });

  readonly releaseForm = this.fb.group({
    releasedOn: [
      this.today as Date | null,
      Validators.required
    ],
    note: [
      '',
      Validators.maxLength(1000)
    ]
  });

  /** A renewal starts from the insurer on record; the policy number and expiry are the new policy's. */
  readonly insuranceForm = this.fb.group({
    insurer: [
      this.data.valuation.insurer ?? '',
      [
        Validators.required,
        Validators.maxLength(200)
      ]
    ],
    policyNo: [
      '',
      [
        Validators.required,
        Validators.maxLength(100)
      ]
    ],
    expiresOn: [
      null as Date | null,
      Validators.required
    ]
  });

  get title(): string {
    switch (this.data.kind) {
      case 'hold':
        return this.data.valuation.holdExpected === 'MORTGAGE'
          ? 'lending.pledge.Record mortgage'
          : 'lending.pledge.Record hold';
      case 'release':
        return 'lending.pledge.Record release';
      default:
        return this.renewing ? 'lending.pledge.Renew insurance' : 'lending.pledge.Add insurance';
    }
  }

  save(): void {
    const form =
      this.data.kind === 'hold' ? this.holdForm : this.data.kind === 'release' ? this.releaseForm : this.insuranceForm;
    if (form.invalid || this.busy()) {
      form.markAllAsTouched();
      return;
    }
    const { loanId, valuation } = this.data;
    const call =
      this.data.kind === 'hold'
        ? this.appraisals.hold(loanId, valuation.id, {
            kind: valuation.holdExpected ?? 'HOLD',
            reference: this.holdForm.value.reference.trim(),
            heldOn: day(this.holdForm.value.heldOn)
          })
        : this.data.kind === 'release'
          ? this.appraisals.release(loanId, valuation.id, {
              releasedOn: day(this.releaseForm.value.releasedOn),
              note: this.releaseForm.value.note?.trim() || null
            })
          : this.appraisals.insure(loanId, valuation.id, {
              insurer: this.insuranceForm.value.insurer.trim(),
              policyNo: this.insuranceForm.value.policyNo.trim(),
              expiresOn: day(this.insuranceForm.value.expiresOn)
            });
    this.busy.set(true);
    this.refused.set(null);
    call.subscribe({
      next: (appraisal) => this.ref.close(appraisal),
      error: (e) => {
        this.refused.set(refusalText(e) ?? this.translate.instant('lending.pledge.saveFailed'));
        this.busy.set(false);
      }
    });
  }
}

function day(value: Date | null | undefined): string {
  return moment(value).format('YYYY-MM-DD');
}
