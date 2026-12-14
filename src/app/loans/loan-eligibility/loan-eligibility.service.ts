/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, of, switchMap } from 'rxjs';
import { AuthenticationService } from 'app/core/authentication/authentication.service';
import { SILENT_ERRORS } from 'app/core/http/error-handler.interceptor';
import {
  CodeOption,
  CollateralKind,
  CollateralProductOption,
  CollateralTypeOption,
  GlAccountOption,
  LoanEligibilityCheckRequest,
  LoanEligibilityCheckResponse,
  LoanEligibilityCommandResult,
  LoanEligibilityRulesResponse,
  LoanEligibilitySettings,
  SavingsProductOption
} from './loan-eligibility.models';

const BASE = '/nepal/loan-eligibility';

/**
 * Whether a member may borrow, by the cooperative's own rules (fineract-dbug #154; docs/loan-eligibility.md): the
 * check before an application is made, the settings that switch the rules on and set their numbers, and the
 * lookups the settings tab's selects need.
 */
@Injectable({ providedIn: 'root' })
export class LoanEligibilityService {
  private http = inject(HttpClient);
  private authenticationService = inject(AuthenticationService);

  /** Whether the signed-in user holds one of these permissions, or all functions (or all-functions-read for a READ_ one). */
  private can(...permissions: string[]): boolean {
    const held: string[] = this.authenticationService.getCredentials()?.permissions ?? [];
    if (held.includes('ALL_FUNCTIONS')) {
      return true;
    }
    return permissions.some((p) => held.includes(p) || (p.startsWith('READ_') && held.includes('ALL_FUNCTIONS_READ')));
  }

  canRead(): boolean {
    return this.can('READ_LOANELIGIBILITY');
  }

  canUpdate(): boolean {
    return this.can('UPDATE_LOANELIGIBILITY');
  }

  rules(): Observable<LoanEligibilityRulesResponse> {
    return this.http.get<LoanEligibilityRulesResponse>(`${BASE}/rules`);
  }

  updateRules(settings: LoanEligibilitySettings): Observable<LoanEligibilityCommandResult> {
    return this.http.put<LoanEligibilityCommandResult>(`${BASE}/rules`, settings);
  }

  /** With `silent`, a refusal raises no alert (a check run as the officer types). */
  check(request: LoanEligibilityCheckRequest, silent = false): Observable<LoanEligibilityCheckResponse> {
    let params = new HttpParams().set('clientId', request.clientId).set('collateral', request.collateral);
    if (request.amount != null) {
      params = params.set('amount', request.amount);
    }
    if (request.collateralValue != null) {
      params = params.set('collateralValue', request.collateralValue);
    }
    if (request.guarantors != null) {
      params = params.set('guarantors', request.guarantors);
    }
    const context = silent ? new HttpContext().set(SILENT_ERRORS, true) : undefined;
    return this.http.get<LoanEligibilityCheckResponse>(BASE, { params, context });
  }

  // ---- settings tab lookups
  // Each needs a permission beyond READ_LOANELIGIBILITY (accounts, savings products, codes). A read-only user lacking one
  // gets an empty list and still sees the saved values, so a refusal here raises no alert (#524).
  private readonly lookupContext = new HttpContext().set(SILENT_ERRORS, true);

  glAccounts(): Observable<GlAccountOption[]> {
    return this.http.get<GlAccountOption[]>('/glaccounts', {
      params: new HttpParams().set('type', 3).set('usage', 1).set('disabled', false),
      context: this.lookupContext
    });
  }

  savingsProducts(): Observable<SavingsProductOption[]> {
    return this.http.get<SavingsProductOption[]>('/savingsproducts', { context: this.lookupContext });
  }

  collateralProducts(): Observable<CollateralProductOption[]> {
    return this.http.get<CollateralProductOption[]>('/collateral-management', { context: this.lookupContext });
  }

  /** The values of Fineract's `LoanCollateral` code - the types offered by "Add Collateral" on a loan's page. */
  collateralTypes(): Observable<CollateralTypeOption[]> {
    return this.http.get<CodeOption[]>('/codes', { context: this.lookupContext }).pipe(
      map((codes) => codes.find((c) => c.name === 'LoanCollateral')?.id),
      switchMap((codeId) =>
        codeId == null
          ? of([])
          : this.http.get<CollateralTypeOption[]>(`/codes/${codeId}/codevalues`, { context: this.lookupContext })
      )
    );
  }
}
