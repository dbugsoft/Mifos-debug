/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { describe, it, expect } from '@jest/globals';
import { cloneDeep } from 'lodash';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { LendingPolicyService, policyChanges } from './lending-policy.service';

const before = {
  fileRequiredForApproval: false,
  documents: [
    { code: 'APPLICATION_FORM', label: 'Form', appliesTo: ['ANY'], required: true },
    { code: 'TRACE_MAP', label: 'Map', appliesTo: ['LAND'], required: true }
  ],
  valuation: { marginPercent: 30 }
};

describe('policyChanges', () => {
  it('lists nothing for the same policy', () => {
    expect(policyChanges(before, cloneDeep(before))).toEqual([]);
  });

  it('names a switch turned on, an item added and an edited field by code, without the order', () => {
    const after = cloneDeep(before);
    after.fileRequiredForApproval = true;
    after.documents.push({ code: 'OWN_ITEM', label: 'Own', appliesTo: ['ANY'], required: false });
    after.documents[1].required = false;

    expect(policyChanges(before, after)).toEqual([
      'fileRequiredForApproval: false → true',
      'documents › TRACE_MAP › required: true → false',
      'documents › OWN_ITEM › label: — → Own',
      'documents › OWN_ITEM › appliesTo: — → ANY',
      'documents › OWN_ITEM › required: — → false'
    ]);
  });

  it('names a pure reorder, and reads a left-out field as null', () => {
    const after = cloneDeep(before);
    after.documents.reverse();
    const withNull = { ...after, valuation: { marginPercent: 30, holdUpTo: null as number | null } };

    expect(policyChanges(before, withNull)).toEqual([
      'documents › order: APPLICATION_FORM, TRACE_MAP → TRACE_MAP, APPLICATION_FORM'
    ]);
  });

  it('names a purpose limit by its purpose, not its place in the list', () => {
    const was = { limits: { purposes: [{ purposeId: 41, maxSharePercent: 60, maxLoan: null as number | null }] } };
    const now = {
      limits: {
        purposes: [
          { purposeId: 43, maxSharePercent: null as number | null, maxLoan: 2500000 },
          { purposeId: 41, maxSharePercent: 55, maxLoan: null }
        ]
      }
    };
    expect(policyChanges(was, now)).toEqual([
      'limits › purposes › purpose 41 › maxSharePercent: 60 → 55',
      'limits › purposes › purpose 43 › maxLoan: — → 2500000'
    ]);
  });
});

describe('LendingPolicyService.loanPurposes', () => {
  it('reads the values of the LoanPurpose code, inactive ones too', () => {
    TestBed.configureTestingModule({ providers: [
        provideHttpClient(),
        provideHttpClientTesting()
      ] });
    const http = TestBed.inject(HttpTestingController);
    let purposes: unknown;
    TestBed.inject(LendingPolicyService)
      .loanPurposes()
      .subscribe((p) => (purposes = p));
    http.expectOne('/codes').flush([
      { id: 2, name: 'Gender' },
      { id: 7, name: 'LoanPurpose' }
    ]);
    http.expectOne('/codes/7/codevalues').flush([
      { id: 41, name: 'Agriculture', active: true },
      { id: 42, name: 'Old', active: false }
    ]);
    expect(purposes).toEqual([
      { id: 41, name: 'Agriculture', active: true },
      { id: 42, name: 'Old', active: false }
    ]);
    http.verify();
  });
});
