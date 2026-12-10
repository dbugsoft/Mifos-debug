/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { PolicyDocument } from '../policy/lending-policy.service';
import {
  ApplyService,
  apiReason,
  buildApplication,
  fullFormReason,
  papersFor,
  repaymentsFor,
  securitiesOf
} from './apply.service';

const template = {
  repaymentEvery: 1,
  repaymentFrequencyType: { id: 2 },
  interestRatePerPeriod: 1.2,
  amortizationType: { id: 1 },
  interestType: { id: 0 },
  interestCalculationPeriodType: { id: 1 },
  transactionProcessingStrategyCode: 'mifos-standard-strategy',
  charges: [{ chargeId: 7, amount: 500, chargeTimeType: { id: 1 } }],
  loanOfficerOptions: [{ id: 4 }]
};

describe('fullFormReason', () => {
  it('lets the panel apply with a plain product', () => {
    expect(fullFormReason(template)).toBeNull();
  });

  it('sends a loan datatable or an open charge to the full form, but not the list of funds', () => {
    expect(fullFormReason({ ...template, datatables: [{ registeredTableName: 'x' }] })).toBe('DATATABLE');
    expect(fullFormReason({ ...template, fundOptions: [{ id: 1 }] })).toBeNull();
    expect(fullFormReason({ ...template, charges: [{ chargeId: 8, amount: null }] })).toBe('CHARGE');
    expect(fullFormReason({ ...template, charges: [{ chargeId: 9, amount: 10, chargeTimeType: { id: 2 } }] })).toBe(
      'CHARGE'
    );
  });
});

describe('papers', () => {
  const docs: PolicyDocument[] = [
    { code: 'APPLICATION_FORM', label: 'Form', appliesTo: ['ANY'], required: true },
    { code: 'LALPURJA', label: 'Land deed', appliesTo: ['LAND'], required: true },
    { code: 'GUARANTOR_FORM', label: 'Guarantor', appliesTo: ['GUARANTORS'], required: true },
    { code: 'FD_RECEIPT', label: 'Deposit', appliesTo: [
        'DEPOSIT',
        'OTHER_COLLATERAL'
      ], required: false }
  ];
  const codes = (list: PolicyDocument[]) => list.map((d) => d.code);

  it('lists ANY documents and those of the chosen security', () => {
    expect(codes(papersFor(docs, securitiesOf('LAND_CITY', 0)))).toEqual([
      'APPLICATION_FORM',
      'LALPURJA'
    ]);
    expect(codes(papersFor(docs, securitiesOf('GOLD_SILVER', 0)))).toEqual([
      'APPLICATION_FORM',
      'FD_RECEIPT'
    ]);
  });

  it('counts guarantors only for a loan with no collateral', () => {
    expect(codes(papersFor(docs, securitiesOf('NONE', 2)))).toEqual([
      'APPLICATION_FORM',
      'GUARANTOR_FORM'
    ]);
    expect(codes(papersFor(docs, securitiesOf('NONE', 0)))).toEqual(['APPLICATION_FORM']);
  });
});

describe('repaymentsFor', () => {
  it('divides the term by the repayment interval, or refuses one that does not divide', () => {
    expect(repaymentsFor(24, 1)).toBe(24);
    expect(repaymentsFor(24, 3)).toBe(8);
    expect(repaymentsFor(25, 3)).toBeNull();
    expect(repaymentsFor(0, 1)).toBeNull();
  });
});

describe('buildApplication', () => {
  const values = { clientId: 512, productId: 3, principal: 300000, term: 24, purposeId: 11 };

  it('puts the panel on the product defaults, dated the business date', () => {
    const body = buildApplication(template, values, 4, '01 December 2026', 'en', 'dd MMMM yyyy');
    expect(body).toEqual(
      expect.objectContaining({
        clientId: 512,
        productId: 3,
        principal: 300000,
        numberOfRepayments: 24,
        loanTermFrequency: 24,
        loanTermFrequencyType: 2,
        interestRatePerPeriod: 1.2,
        loanPurposeId: 11,
        loanOfficerId: 4,
        submittedOnDate: '01 December 2026',
        expectedDisbursementDate: '01 December 2026',
        charges: [{ chargeId: 7, amount: 500 }]
      })
    );
  });

  it('leaves out an officer who is not one of the product`s loan officers, and an empty purpose', () => {
    const body = buildApplication(template, { ...values, purposeId: null }, 9, 'd', 'en', 'f');
    expect(body['loanOfficerId']).toBeUndefined();
    expect(body['loanPurposeId']).toBeUndefined();
  });
});

describe('ApplyService', () => {
  it('asks for one page of members and fills what the answer leaves out', () => {
    TestBed.configureTestingModule({ providers: [
        provideHttpClient(),
        provideHttpClientTesting()
      ] });
    const http = TestBed.inject(HttpTestingController);
    let page: any;
    TestBed.inject(ApplyService)
      .applicants({ scope: 'office', search: ' sita ', offset: 0, limit: 25 })
      .subscribe((p) => (page = p));
    const req = http.expectOne((r) => r.url === '/nepal/lending/applicants');
    expect(req.request.params.toString()).toBe('scope=office&offset=0&limit=25&search=sita');
    req.flush({ staffLinked: true, total: 1, rows: [{ clientId: 1, name: 'Sita' }] });
    expect(page.rows[0]).toEqual(expect.objectContaining({ savings: 0, owes: 0, hints: [], pendingLoanId: null }));
    http.verify();
  });
});

describe('apiReason', () => {
  it('takes the first error Fineract lists, else its summary, else nothing', () => {
    expect(
      apiReason({
        error: { defaultUserMessage: 'Summary', errors: [{ defaultUserMessage: 'Expected disbursement date' }] }
      })
    ).toBe('Expected disbursement date');
    expect(apiReason({ error: { defaultUserMessage: 'Summary' } })).toBe('Summary');
    expect(apiReason({ status: 0 })).toBeNull();
  });
});
