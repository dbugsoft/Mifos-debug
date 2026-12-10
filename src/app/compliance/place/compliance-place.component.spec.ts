/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { Observable, Subject, of } from 'rxjs';
import { AuthenticationService } from 'app/core/authentication/authentication.service';
import { ComplianceService } from '../compliance.service';
import { ComplianceAccess } from '../compliance.models';
import { CompliancePlaceComponent } from './compliance-place.component';

describe('a compliance place the role may not open (fineract-dbug#477)', () => {
  function placeFor(permissions: string[], answer: Observable<ComplianceAccess>): CompliancePlaceComponent {
    const access = signal<ComplianceAccess>({ permissions: [], showMenu: false, holders: null });
    answer.subscribe((a) => access.set(a));
    TestBed.configureTestingModule({
      providers: [
        { provide: ActivatedRoute, useValue: { data: of({ place: 'REPORTS' }) } },
        { provide: AuthenticationService, useValue: { getCredentials: () => ({ permissions }) } },
        {
          provide: ComplianceService,
          useValue: {
            access,
            loadAccess: () => answer,
            can: (...anyOf: string[]) => anyOf.some((p) => access().permissions.includes(p))
          }
        }
      ]
    });
    return TestBed.runInInjectionContext(() => new CompliancePlaceComponent());
  }

  const ceo: ComplianceAccess = { permissions: ['READ_AMLSUMMARY'], showMenu: true, holders: null };
  const officer: ComplianceAccess = { permissions: ['READ_AMLCOMPLIANCE'], showMenu: true, holders: null };

  it('says it is not open when the role has none of its pages', () => {
    expect(placeFor([], of(ceo)).closed()).toBe(true);
  });

  it('opens as before for a role with its pages', () => {
    const place = placeFor([], of(officer));
    expect(place.closed()).toBe(false);
    expect(place.tabs().length).toBeGreaterThan(0);
  });

  it('does not say "not open" while the access answer is still on its way', () => {
    expect(placeFor([], new Subject<ComplianceAccess>()).closed()).toBe(false);
  });
});
