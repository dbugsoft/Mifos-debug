/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { HttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MemberAddressService } from 'app/clients/member-address/member-address.service';
import { LoansService } from 'app/loans/loans.service';
import { of, throwError } from 'rxjs';
import { AppraisalService } from '../../appraisal/appraisal.service';
import { ApprovalService } from '../../approval/approval.service';
import { OfferService } from './offer.service';

describe('OfferService letter', () => {
  function letter(get: (url: string) => any) {
    TestBed.configureTestingModule({
      providers: [
        { provide: HttpClient, useValue: { get: jest.fn(get) } },
        {
          provide: LoansService,
          useValue: {
            // Fineract's loan collateral rows carry no name, only the client collateral's id and the totals
            getLoanAccountResource: () =>
              of({
                collateral: [
                  { id: 142, clientCollateralId: 284, quantity: 12, total: 3529200, totalCollateral: 3529200 }
                ]
              }),
            getGuarantors: () => of([])
          }
        },
        { provide: AppraisalService, useValue: { get: () => of(null) } },
        { provide: ApprovalService, useValue: { get: () => of(null) } },
        { provide: MemberAddressService, useValue: { getAddresses: () => of([]) } }
      ]
    });
    let out: any;
    TestBed.inject(OfferService)
      .letter(1017, 743)
      .subscribe((s) => (out = s));
    return { out, http: TestBed.inject(HttpClient) as any };
  }

  it("names each collateral from the member's own collateral", () => {
    const { out, http } = letter((url) => of(url.includes('/collaterals/') ? { id: 284, name: 'Gold' } : null));
    expect(http.get).toHaveBeenCalledWith('/clients/743/collaterals/284');
    expect(out.loan.collateral).toEqual([expect.objectContaining({ name: 'Gold', totalCollateral: 3529200 })]);
  });

  it('keeps the letter when a collateral cannot be read', () => {
    const { out } = letter((url) => (url.includes('/collaterals/') ? throwError(() => new Error('404')) : of(null)));
    expect(out.loan.collateral).toEqual([expect.objectContaining({ name: undefined, total: 3529200 })]);
  });
});
