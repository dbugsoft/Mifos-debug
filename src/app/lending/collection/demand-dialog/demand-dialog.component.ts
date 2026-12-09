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
import { TranslateService } from '@ngx-translate/core';
import moment from 'moment';
import { SettingsService } from 'app/settings/settings.service';
import { NepaliDateInputComponent } from 'app/shared/nepali-date-input/nepali-date-input.component';
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';
import { businessToday } from '../../appraisal/appraisal.service';
import {
  CHANNELS,
  Channel,
  Demand,
  DemandService,
  DemandStep,
  NOT_ACTIVE,
  errorCode,
  stepLabel
} from '../demand.service';

export interface DemandDialogData {
  loanId: number;
  kind: 'step' | 'promise';
  steps: DemandStep[];
  /** Offered first in the step form. */
  stepDue: string | null;
  /** Offered first in the promise form. */
  overdueAmount: number;
}

/** What the dialog closes with: the loan's demand after the write, or NOT_ACTIVE when the loan takes no new rows. */
export type DemandDialogResult = Demand | typeof NOT_ACTIVE;

/** How far ahead a promise starts: a week, the usual "I will pay next week". */
const PROMISE_DAYS_AHEAD = 7;

/**
 * Record a demand step done (step, date, channel, dispatch no., note) or a promise to pay (date, amount) on one loan
 * (fineract-dbug #476). Dates are picked in BS; a step cannot be done in the future and a promise is today or later.
 */
@Component({
  selector: 'mifosx-demand-dialog',
  templateUrl: './demand-dialog.component.html',
  styleUrls: ['./demand-dialog.component.scss'],
  imports: [
    ...STANDALONE_SHARED_IMPORTS,
    MatDialogModule,
    NepaliDateInputComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DemandDialogComponent {
  readonly data = inject<DemandDialogData>(MAT_DIALOG_DATA);
  private ref = inject(MatDialogRef<DemandDialogComponent, DemandDialogResult>);
  private fb = inject(FormBuilder);
  private demand = inject(DemandService);
  private translate = inject(TranslateService);

  readonly channels = CHANNELS;
  /** The business date, as the backend checks "not in the future" and "today or later". */
  readonly today = businessToday(inject(SettingsService).businessDate).toDate();
  readonly busy = signal(false);

  readonly stepForm = this.fb.group({
    step: [
      this.data.stepDue ?? this.data.steps[0]?.code ?? null,
      Validators.required
    ],
    doneOn: [
      this.today as Date | null,
      Validators.required
    ],
    channel: [
      'BY_HAND' as Channel,
      Validators.required
    ],
    reference: [
      '',
      Validators.maxLength(100)
    ],
    note: [
      '',
      Validators.maxLength(2000)
    ]
  });

  readonly promiseForm = this.fb.group({
    date: [
      moment(this.today).add(PROMISE_DAYS_AHEAD, 'days').toDate() as Date | null,
      Validators.required
    ],
    amount: [
      this.data.overdueAmount || (null as number | null),
      [
        Validators.required,
        Validators.min(0.01)
      ]
    ]
  });

  label(code: string): string {
    return stepLabel(this.translate, code, this.data.steps);
  }

  save(): void {
    const form = this.data.kind === 'step' ? this.stepForm : this.promiseForm;
    if (form.invalid || this.busy()) {
      form.markAllAsTouched();
      return;
    }
    const call =
      this.data.kind === 'step'
        ? this.demand.recordStep(this.data.loanId, {
            step: this.stepForm.value.step,
            doneOn: moment(this.stepForm.value.doneOn).format('YYYY-MM-DD'),
            channel: this.stepForm.value.channel,
            reference: blankToNull(this.stepForm.value.reference),
            note: blankToNull(this.stepForm.value.note)
          })
        : this.demand.recordPromise(this.data.loanId, {
            date: moment(this.promiseForm.value.date).format('YYYY-MM-DD'),
            amount: this.promiseForm.value.amount
          });
    this.busy.set(true);
    // A refusal shows the backend's message through the app's alert, and the dialog stays open to fix it; a loan that
    // takes no new rows closes it, so the tab can hide its buttons.
    call.subscribe({
      next: (demand) => this.ref.close(demand),
      error: (e) => {
        this.busy.set(false);
        if (errorCode(e) === NOT_ACTIVE) {
          this.ref.close(NOT_ACTIVE);
        }
      }
    });
  }
}

function blankToNull(value: string | null | undefined): string | null {
  const text = (value ?? '').trim();
  return text ? text : null;
}
