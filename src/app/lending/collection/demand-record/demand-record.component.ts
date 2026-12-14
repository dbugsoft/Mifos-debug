/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, Validators } from '@angular/forms';
import { MatProgressBar } from '@angular/material/progress-bar';
import {
  MatCell,
  MatCellDef,
  MatColumnDef,
  MatHeaderCell,
  MatHeaderCellDef,
  MatHeaderRow,
  MatHeaderRowDef,
  MatRow,
  MatRowDef,
  MatTable
} from '@angular/material/table';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { TranslateService } from '@ngx-translate/core';
import moment from 'moment';
import { grouped } from 'app/coop-dashboard/coop-format';
import { BsCalendarService } from 'app/core/bs-calendar/bs-calendar.service';
import { OrganizationService } from 'app/organization/organization.service';
import { SettingsService } from 'app/settings/settings.service';
import { NepaliDateInputComponent } from 'app/shared/nepali-date-input/nepali-date-input.component';
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';
import { businessToday } from '../../appraisal/appraisal.service';
import { LoanFileService } from '../../files/loan-file.service';
import { DemandRegister, DemandService, DemandStep, RegisterRow, stepLabel } from '../demand.service';

/** The columns before the steps', which follow the policy. */
const FIXED_COLUMNS = [
  'borrower',
  'memberNo',
  'address',
  'takenOn',
  'purpose',
  'outstanding',
  'overdueSince'
];

/**
 * Loan management › Demand record (fineract-dbug #354): for a period and an office, one row per loan with a step done
 * in it and the day each step was done, printable. The period starts on this BS month.
 */
@Component({
  selector: 'mifosx-demand-record',
  templateUrl: './demand-record.component.html',
  styleUrls: ['./demand-record.component.scss'],
  imports: [
    ...STANDALONE_SHARED_IMPORTS,
    FaIconComponent,
    MatProgressBar,
    MatTable,
    MatColumnDef,
    MatHeaderCellDef,
    MatHeaderCell,
    MatCellDef,
    MatCell,
    MatHeaderRowDef,
    MatHeaderRow,
    MatRowDef,
    MatRow,
    NepaliDateInputComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DemandRecordComponent implements OnInit {
  private demand = inject(DemandService);
  private files = inject(LoanFileService);
  private organization = inject(OrganizationService);
  private bs = inject(BsCalendarService);
  private translate = inject(TranslateService);
  private destroyRef = inject(DestroyRef);

  readonly today = businessToday(inject(SettingsService).businessDate).toDate();
  readonly form = inject(FormBuilder).group({
    from: [
      null as Date | null,
      Validators.required
    ],
    to: [
      null as Date | null,
      Validators.required
    ],
    office: [null as number | null]
  });

  readonly offices = signal<{ id: number; name: string }[]>([]);
  readonly record = signal<DemandRegister | null>(null);
  readonly loading = signal(false);
  readonly failed = signal(false);
  /** The office the record on screen was shown for: the printed title names it, whatever the box says now. */
  private readonly shownOffice = signal<number | null>(null);
  readonly columns = computed(() => [
    ...FIXED_COLUMNS,
    ...(this.record()?.steps ?? []).map((s) => s.code)
  ]);

  ngOnInit(): void {
    this.form.patchValue(bsMonthOf(this.bs, this.today));
    this.organization
      .getOffices()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (offices: any[]) => this.offices.set(offices ?? []), error: () => this.offices.set([]) });
    this.show();
  }

  show(): void {
    const { from, to, office } = this.form.value;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.demand
      .register(day(from), day(to), office ?? null)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          this.record.set(r);
          this.shownOffice.set(office ?? null);
          this.failed.set(false);
          this.loading.set(false);
        },
        error: () => {
          this.record.set(null);
          this.failed.set(true);
          this.loading.set(false);
        }
      });
  }

  print(): void {
    window.print();
  }

  /** The office in the record's title, so a printed copy says whose loans it lists. */
  officeName(): string {
    const id = this.shownOffice();
    return id == null
      ? this.translate.instant('lending.work.All offices')
      : (this.offices().find((o) => o.id === id)?.name ?? '');
  }

  /** A step's column heading: the language file's words by code, else the policy's label. */
  stepHeading(code: string): string {
    return stepLabel(this.translate, code, (this.record()?.steps ?? []) as DemandStep[]);
  }

  /** The member's permanent address, in Nepali when the screen is. */
  address(row: RegisterRow): string {
    const nepali = this.translate.currentLang?.startsWith('ne');
    return (nepali ? row.addressNp || row.address : row.address || row.addressNp) ?? '—';
  }

  amount(value: number | null): string {
    return grouped(value);
  }

  date(value: string | null | undefined): string {
    return this.files.bsDate(value) || '—';
  }
}

/** The BS month a day falls in, as AD dates; the AD month when the BS calendar has no data for it. */
export function bsMonthOf(
  bs: Pick<BsCalendarService, 'toBs' | 'toAd' | 'daysInMonth'>,
  day: Date
): { from: Date; to: Date } {
  const today = bs.toBs(day);
  const days = today ? bs.daysInMonth(today.year, today.month) : null;
  const from = today && days ? bs.toAd({ ...today, day: 1 }) : null;
  const to = today && days ? bs.toAd({ ...today, day: days }) : null;
  return from && to
    ? { from, to }
    : { from: moment(day).startOf('month').toDate(), to: moment(day).endOf('month').startOf('day').toDate() };
}

function day(value: Date | null | undefined): string {
  return moment(value).format('YYYY-MM-DD');
}
