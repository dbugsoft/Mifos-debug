/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { describe, it, expect } from '@jest/globals';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ExposureService, exposureWithNulls } from './exposure.service';

describe('ExposureService', () => {
  const setup = () => {
    TestBed.configureTestingModule({ providers: [
        provideHttpClient(),
        provideHttpClientTesting()
      ] });
    return { service: TestBed.inject(ExposureService), http: TestBed.inject(HttpTestingController) };
  };

  it('asks for one office only when one is chosen', () => {
    const { service, http } = setup();
    service.get(null).subscribe();
    expect(http.expectOne('/nepal/lending/exposure').request.params.has('officeId')).toBe(false);
    service.get(3).subscribe();
    http.expectOne('/nepal/lending/exposure?officeId=3').flush({});
    http.verify();
  });

  it('reads left-out fields as null', () => {
    const e = exposureWithNulls({
      total: 100,
      purposes: [{ purposeId: 41, name: 'Agriculture', outstanding: 60, sharePercent: 60, state: 'OVER' } as never],
      noPurpose: { outstanding: 40, sharePercent: 40, state: 'NO_LIMIT' } as never,
      terms: [{ code: 'LONG', label: 'Long-term' } as never]
    });
    expect(e.purposes[0].limitPercent).toBeNull();
    expect(e.purposes[0].maxLoan).toBeNull();
    expect(e.noPurpose.name).toBeNull();
    expect(e.terms[0]).toEqual({ code: 'LONG', label: 'Long-term', upToMonths: null, maxLoan: null });
    expect(e.enforced).toBe(false);
  });

  it('gives an empty exposure for an empty answer', () => {
    const e = exposureWithNulls({});
    expect(e.total).toBe(0);
    expect(e.purposes).toEqual([]);
    expect(e.noPurpose.state).toBe('NO_LIMIT');
  });
});
