/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { Observable, firstValueFrom, isObservable, of } from 'rxjs';
import { AccountingService } from 'app/accounting/accounting.service';
import { AuthenticationService } from 'app/core/authentication/authentication.service';
import { ComplianceService } from 'app/compliance/compliance.service';
import { dashboardLandingGuard, mayRead, officesIfAllowedResolver } from './landing';

describe('landing after sign-in (fineract-dbug#477)', () => {
  const getOffices = jest.fn((): Observable<unknown[]> => of([{ id: 1 }]));
  const loadAccess = jest.fn();

  function signedInWith(permissions: string[], showMenu: boolean): void {
    getOffices.mockClear();
    loadAccess.mockReset().mockReturnValue(of({ permissions: [], showMenu, holders: null }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthenticationService,
          useValue: { getCredentials: () => ({ permissions, roles: [] as string[] }) }
        },
        { provide: AccountingService, useValue: { getOffices } },
        { provide: ComplianceService, useValue: { loadAccess } }
      ]
    });
  }

  async function landing(): Promise<boolean | string> {
    const answer = TestBed.runInInjectionContext(() =>
      dashboardLandingGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot)
    );
    const value = isObservable(answer) ? await firstValueFrom(answer) : answer;
    return value instanceof UrlTree ? TestBed.inject(Router).serializeUrl(value) : (value as boolean);
  }

  async function offices(): Promise<unknown[]> {
    const answer = TestBed.runInInjectionContext(() =>
      officesIfAllowedResolver({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot)
    );
    return firstValueFrom(answer as Observable<unknown[]>);
  }

  it('a role that reads offices and the cooperative dashboard gets the dashboard with its offices, as before', async () => {
    signedInWith(
      [
        'READ_OFFICE',
        'READ_NEPALDASHBOARD'
      ],
      true
    );
    expect(await landing()).toBe(true);
    expect(await offices()).toEqual([{ id: 1 }]);
    expect(loadAccess).not.toHaveBeenCalled();
  });

  it('the compliance officer (offices, no cooperative dashboard, compliance menu) lands on Today (#503)', async () => {
    signedInWith(
      [
        'READ_OFFICE',
        'READ_CLIENT',
        'READ_AMLCOMPLIANCE'
      ],
      true
    );
    expect(await landing()).toBe('/compliance');
    expect(loadAccess).toHaveBeenCalledWith(true);
  });

  it('a role that reads offices but has neither the cooperative dashboard nor compliance keeps the dashboard', async () => {
    signedInWith(
      [
        'READ_OFFICE',
        'READ_CLIENT'
      ],
      false
    );
    expect(await landing()).toBe(true);
  });

  it('a read-everything role with the compliance menu lands on Today; without the menu it keeps the dashboard', async () => {
    signedInWith(
      [
        'ALL_FUNCTIONS_READ',
        'READ_AMLCOMPLIANCE'
      ],
      true
    );
    expect(await landing()).toBe('/compliance');
    TestBed.resetTestingModule();
    signedInWith(['ALL_FUNCTIONS_READ'], false);
    expect(await landing()).toBe(true);
  });

  it('the super user and a read-everything role count as reading offices', async () => {
    signedInWith(['ALL_FUNCTIONS'], false);
    expect(await landing()).toBe(true);
    TestBed.resetTestingModule();
    signedInWith(['ALL_FUNCTIONS_READ'], false);
    expect(await landing()).toBe(true);
  });

  it('the chief executive (no office access, compliance menu) lands on Compliance and offices are not asked', async () => {
    signedInWith(
      [
        'MANAGE_AMLGOVERNANCE',
        'READ_CLIENT',
        'READ_AMLDECISIONS',
        'READ_AMLSUMMARY'
      ],
      true
    );
    expect(await landing()).toBe('/compliance');
    expect(loadAccess).toHaveBeenCalledWith(true);
    expect(await offices()).toEqual([]);
    expect(getOffices).not.toHaveBeenCalled();
  });

  it('a role with neither still opens the dashboard, without the office filter', async () => {
    signedInWith(['READ_CLIENT'], false);
    expect(await landing()).toBe(true);
    expect(await offices()).toEqual([]);
  });

  it('may read: the permission itself, read-everything or the super user; nothing else', () => {
    expect(mayRead('READ_CONFIGURATION', ['READ_CONFIGURATION'])).toBe(true);
    expect(mayRead('READ_CONFIGURATION', ['ALL_FUNCTIONS_READ'])).toBe(true);
    expect(mayRead('READ_CONFIGURATION', ['ALL_FUNCTIONS'])).toBe(true);
    expect(
      mayRead('READ_CONFIGURATION', [
        'READ_AMLSUMMARY',
        'UPDATE_CONFIGURATION'
      ])
    ).toBe(false);
    expect(mayRead('READ_CONFIGURATION', [])).toBe(false);
  });
});
