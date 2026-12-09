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
import { MatPaginator, PageEvent } from '@angular/material/paginator';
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
import { Router } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { TranslateService } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { grouped } from 'app/coop-dashboard/coop-format';
import { AuthenticationService } from 'app/core/authentication/authentication.service';
import { OrganizationService } from 'app/organization/organization.service';
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';
import { LoanFileService } from '../../files/loan-file.service';
import {
  DemandPage,
  DemandRow,
  DemandService,
  DemandStep,
  LetterColour,
  allCountAfter,
  needsAction,
  stepLabel
} from '../demand.service';

/** The loan officer filter, as on the work page: the signed-in officer's loans, or everyone's. */
const ME = 'me';
const EVERYONE = '';
/** The chip for every step. */
const ALL = '';

/**
 * Loan management › Collection (fineract-dbug #476, part of #354): overdue loans and loans soon due, with the step due
 * now on each, most days overdue first. A row whose step due now is not done yet stands out; a click opens the
 * loan's Demand tab. A loan officer starts on their own loans.
 */
@Component({
  selector: 'mifosx-collection-page',
  templateUrl: './collection-page.component.html',
  styleUrls: ['./collection-page.component.scss'],
  imports: [
    ...STANDALONE_SHARED_IMPORTS,
    FaIconComponent,
    MatPaginator,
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
    MatRow
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CollectionPageComponent implements OnInit {
  private demand = inject(DemandService);
  private files = inject(LoanFileService);
  private auth = inject(AuthenticationService);
  private organization = inject(OrganizationService);
  private translate = inject(TranslateService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  readonly ME = ME;
  readonly EVERYONE = EVERYONE;
  readonly ALL = ALL;
  readonly pageSizes = [
    10,
    25,
    50,
    100
  ];
  readonly columns = [
    'clientName',
    'mobileNo',
    'overdueAmount',
    'daysOverdue',
    'stepDue',
    'lastStep',
    'promise'
  ];

  readonly step = signal<string>(ALL);
  readonly page = signal<DemandPage>({ counts: {}, total: 0, rows: [] });
  readonly loading = signal(false);
  readonly failed = signal(false);
  readonly offices = signal<{ id: number; name: string }[]>([]);
  readonly policySteps = signal<DemandStep[]>([]);
  readonly pageIndex = signal(0);
  readonly pageSize = signal(25);

  /** Every step of the policy, in its order, as the counts give them. */
  readonly stepCodes = computed(() => Object.keys(this.page().counts));
  /** Every loan the filters find, whatever its step (`allCountAfter`). */
  readonly allCount = signal(0);
  /** The list asked for last; a new filter cancels it, so an older answer never replaces a newer one. */
  private loading$?: Subscription;

  private readonly hasStaffRecord = !!this.auth.getCredentials()?.staffId;
  readonly officer = new FormControl<string>(this.hasStaffRecord ? ME : EVERYONE);
  readonly office = new FormControl<number | null>(null);
  readonly search = new FormControl<string>('');

  ngOnInit(): void {
    this.organization
      .getOffices()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (offices: any[]) => this.offices.set(offices ?? []), error: () => this.offices.set([]) });
    this.demand
      .steps()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (steps) => this.policySteps.set(steps), error: () => this.policySteps.set([]) });

    this.officer.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.reload());
    this.office.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.reload());
    this.search.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload());
    this.load();
  }

  chooseStep(step: string): void {
    if (step !== this.step()) {
      this.step.set(step);
      this.reload();
    }
  }

  private reload(): void {
    this.pageIndex.set(0);
    this.load();
  }

  changePage(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loading$?.unsubscribe();
    this.loading$ = this.demand
      .list({
        step: this.step() || undefined,
        officer: this.officer.value || undefined,
        officeId: this.office.value,
        search: this.search.value ?? '',
        offset: this.pageIndex() * this.pageSize(),
        limit: this.pageSize()
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.page.set(page);
          this.allCount.set(allCountAfter(this.step(), page, this.allCount()));
          this.failed.set(false);
          this.loading.set(false);
        },
        error: () => {
          this.page.update((p) => ({ ...p, rows: [], total: 0 }));
          this.failed.set(true);
          this.loading.set(false);
        }
      });
  }

  open(row: DemandRow): void {
    this.router.navigate([
      '/lending/files',
      row.loanId,
      'demand'
    ]);
  }

  label(code: string | null): string {
    return stepLabel(this.translate, code, this.policySteps());
  }

  colour(code: string | null): LetterColour | null {
    return this.policySteps().find((s) => s.code === code)?.colour ?? null;
  }

  needsAction(row: DemandRow): boolean {
    return needsAction(row);
  }

  amount(value: number | null): string {
    return grouped(value);
  }

  date(value: string | null): string {
    return this.files.bsDate(value);
  }
}
