/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { inject } from '@angular/core';
import { CanActivateFn, ResolveFn, Router } from '@angular/router';
import { Observable, map, of } from 'rxjs';
import { AccountingService } from 'app/accounting/accounting.service';
import { AuthenticationService } from 'app/core/authentication/authentication.service';
import { ComplianceService } from 'app/compliance/compliance.service';

/**
 * Where a login lands after sign-in (fineract-dbug#477). The dashboard needs the offices; a role that cannot read
 * them (the chief executive, the board) was refused there and left on the login page with no message.
 */

/** True when these permissions may read: the read permission itself, read-everything, or the super user. */
export function mayRead(permission: `READ_${string}`, held: readonly string[]): boolean {
  return held.includes(permission) || held.includes('ALL_FUNCTIONS_READ') || held.includes('ALL_FUNCTIONS');
}

/** True when the signed-in role may read offices. */
function readsOffices(): boolean {
  return mayRead('READ_OFFICE', inject(AuthenticationService).getCredentials()?.permissions ?? []);
}

/**
 * True when the signed-in role is given the cooperative dashboard by name, or is the super user. A read-everything
 * role (ALL_FUNCTIONS_READ) is not counted: it is how the compliance officer's role is set up on some servers, and
 * she should still land on Compliance.
 */
function readsCooperativeDashboard(): boolean {
  const held = inject(AuthenticationService).getCredentials()?.permissions ?? [];
  return held.includes('READ_NEPALDASHBOARD') || held.includes('ALL_FUNCTIONS');
}

/**
 * A role that has the Compliance menu but cannot use the dashboard (no office access, or no cooperative dashboard, as
 * the compliance officer: fineract-dbug#503) lands on Compliance › Today instead.
 */
export const dashboardLandingGuard: CanActivateFn = () => {
  if (readsOffices() && readsCooperativeDashboard()) {
    return true;
  }
  const router = inject(Router);
  // asked afresh: signing out does not reload the page, so a cached answer may be the previous user's
  return inject(ComplianceService)
    .loadAccess(true)
    .pipe(map((access) => (access.showMenu ? router.createUrlTree(['/compliance']) : true)));
};

/** The dashboard's office filter: the offices, or none for a role that may not read them, so the page still opens. */
export const officesIfAllowedResolver: ResolveFn<unknown[]> = (): Observable<unknown[]> =>
  readsOffices() ? inject(AccountingService).getOffices() : of([]);
