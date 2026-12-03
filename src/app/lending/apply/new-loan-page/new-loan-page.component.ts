/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl } from '@angular/forms';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatDialog } from '@angular/material/dialog';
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
import { Router, RouterLink } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { grouped } from 'app/coop-dashboard/coop-format';
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';
import { Applicant, ApplicantPage, ApplicantScope, ApplyService } from '../apply.service';
import { ApplyPanelComponent } from '../apply-panel/apply-panel.component';

/**
 * Loan management › New loan (fineract-dbug #352, ADR-0067): the members a loan officer can apply for, with their
 * savings, what they owe and hints. Opens on the officer's own members; Apply opens the apply panel.
 */
@Component({
  selector: 'mifosx-new-loan-page',
  templateUrl: './new-loan-page.component.html',
  styleUrls: ['./new-loan-page.component.scss'],
  imports: [
    ...STANDALONE_SHARED_IMPORTS,
    FaIconComponent,
    RouterLink,
    MatButtonToggleGroup,
    MatButtonToggle,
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
export class NewLoanPageComponent implements OnInit {
  private apply = inject(ApplyService);
  private dialog = inject(MatDialog);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  readonly columns = [
    'name',
    'savings',
    'owes',
    'note',
    'apply'
  ];
  readonly pageSizes = [
    10,
    25,
    50,
    100
  ];
  readonly grouped = grouped;

  readonly scope = signal<ApplicantScope>('mine');
  readonly page = signal<ApplicantPage>({ staffLinked: true, total: 0, rows: [] });
  readonly loading = signal(false);
  readonly failed = signal(false);
  readonly pageIndex = signal(0);
  readonly pageSize = signal(25);
  readonly search = new FormControl<string>('');

  ngOnInit(): void {
    this.search.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload());
    this.load();
  }

  chooseScope(scope: ApplicantScope): void {
    if (scope && scope !== this.scope()) {
      this.scope.set(scope);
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
    this.apply
      .applicants({
        scope: this.scope(),
        search: this.search.value ?? '',
        offset: this.pageIndex() * this.pageSize(),
        limit: this.pageSize()
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          // No staff record: "my members" is always empty, so the page opens on the office.
          if (!page.staffLinked && this.scope() === 'mine') {
            this.scope.set('office');
            this.load();
            return;
          }
          this.page.set(page);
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

  /** The panel: the whole screen on a phone, a side panel otherwise. Saving opens the new loan's file. */
  openPanel(applicant: Applicant): void {
    const phone = window.matchMedia('(max-width: 599px)').matches;
    this.dialog
      .open(ApplyPanelComponent, {
        data: applicant,
        position: { right: '0', top: '0' },
        height: '100%',
        width: phone ? '100vw' : '560px',
        maxWidth: '100vw',
        autoFocus: false,
        panelClass: 'apply-panel-dialog'
      })
      .afterClosed()
      .subscribe((loanId?: number) => {
        if (loanId) {
          this.router.navigate([
            '/lending/files',
            loanId
          ]);
        }
      });
  }
}
