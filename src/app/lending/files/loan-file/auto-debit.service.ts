/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { SILENT_ERRORS } from 'app/core/http/error-handler.interceptor';
import { Observable } from 'rxjs';

export interface AutoDebitView {
  loanId: number;
  /** The lending policy offers auto-debit at payout; `onByDefault` ticks it already. */
  offerAtPayout: boolean;
  onByDefault: boolean;
  loanActive: boolean;
  on: boolean;
  /** The member's signed request on the loan file; null while it is missing. */
  consent: { recordedByName: string | null; recordedAt: string | null } | null;
  instructions: { savingsAccountId: number; savingsAccountNo: string; product: string }[];
  accounts: { savingsAccountId: number; savingsAccountNo: string; product: string }[];
}

/** Auto-debit of a loan's instalments (fineract-dbug docs/lending.md, "Collecting instalments from savings"). */
@Injectable({ providedIn: 'root' })
export class AutoDebitService {
  private http = inject(HttpClient);

  /** Silent: a user or server without it only sees no auto-debit part. */
  get(loanId: number): Observable<AutoDebitView> {
    return this.http.get<AutoDebitView>(`/nepal/lending/auto-debit/${loanId}`, {
      context: new HttpContext().set(SILENT_ERRORS, true)
    });
  }

  switchOn(loanId: number, savingsAccountId: number): Observable<AutoDebitView> {
    return this.http.post<AutoDebitView>(`/nepal/lending/auto-debit/${loanId}`, { savingsAccountId });
  }
}
