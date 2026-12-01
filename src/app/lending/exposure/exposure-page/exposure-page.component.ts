/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl } from '@angular/forms';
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
import { EMPTY } from 'rxjs';
import { catchError, switchMap, tap } from 'rxjs/operators';
import { grouped } from 'app/coop-dashboard/coop-format';
import { OrganizationService } from 'app/organization/organization.service';
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';
import { LoanFileService } from '../../files/loan-file.service';
import { Exposure, ExposureService, ExposureState, PurposeExposure } from '../exposure.service';

/**
 * Loan management › Exposure (fineract-dbug #355, ADR-0066): money lent out by loan purpose, each purpose's share
 * against its limit, and the largest single loan by term.
 */
@Component({
  selector: 'mifosx-exposure-page',
  templateUrl: './exposure-page.component.html',
  styleUrls: ['./exposure-page.component.scss'],
  imports: [
    ...STANDALONE_SHARED_IMPORTS,
    MatProgressBar,
    MatTable,
    MatColumnDef,
    MatHeaderCell,
    MatHeaderCellDef,
    MatCell,
    MatCellDef,
    MatHeaderRow,
    MatHeaderRowDef,
    MatRow,
    MatRowDef
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ExposurePageComponent implements OnInit {
  private exposures = inject(ExposureService);
  private organization = inject(OrganizationService);
  private files = inject(LoanFileService);
  private destroyRef = inject(DestroyRef);

  readonly columns = [
    'name',
    'loans',
    'outstanding',
    'share',
    'limit',
    'maxLoan',
    'state'
  ];
  readonly termColumns = [
    'label',
    'upTo',
    'maxLoan'
  ];
  readonly office = new FormControl<number | null>(null);
  readonly offices = signal<{ id: number; name: string }[]>([]);
  readonly exposure = signal<Exposure | null>(null);
  readonly loading = signal(false);
  readonly amount = grouped;
  /** A row's colour by its state. */
  readonly stateClass: Record<ExposureState, string> = { OK: 'ok', NEAR: 'near', OVER: 'over', NO_LIMIT: 'none' };

  ngOnInit(): void {
    this.organization
      .getOffices()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (offices: any[]) => this.offices.set(offices ?? []), error: () => this.offices.set([]) });
    this.office.valueChanges
      .pipe(
        tap(() => this.loading.set(true)),
        // A failed call shows the app's error alert and leaves the filter working.
        switchMap((officeId) =>
          this.exposures.get(officeId).pipe(
            catchError(() => {
              this.loading.set(false);
              return EMPTY;
            })
          )
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((e) => {
        this.exposure.set(e);
        this.loading.set(false);
      });
    this.office.setValue(null);
  }

  /** The purposes, then "No purpose recorded" when it has loans. */
  readonly rows = computed<PurposeExposure[]>(() => {
    const e = this.exposure();
    if (!e) {
      return [];
    }
    return e.noPurpose.loans ? [
          ...e.purposes,
          e.noPurpose
        ] : e.purposes;
  });

  /** The bar's fill: the share as a part of its limit, or of the whole when there is no limit. */
  barWidth(p: PurposeExposure): number {
    const of = p.limitPercent || 100;
    return Math.min(100, (p.sharePercent / of) * 100);
  }

  date(value: string | null): string {
    return this.files.bsDate(value);
  }
}
