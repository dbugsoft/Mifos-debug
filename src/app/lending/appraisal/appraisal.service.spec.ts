/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { TestBed } from '@angular/core/testing';
import moment from 'moment';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import {
  Appraisal,
  AppraisalService,
  Valuation,
  businessToday,
  insuranceExpired,
  approvedOn,
  payoutWaitsForSecurity,
  refusalText,
  securitiesShown,
  securityActions,
  withNulls
} from './appraisal.service';

describe('AppraisalService', () => {
  let service: AppraisalService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [
        provideHttpClient(),
        provideHttpClientTesting()
      ] });
    service = TestBed.inject(AppraisalService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads a half-done appraisal with its left-out fields as null', () => {
    let a: Appraisal;
    service.get(81).subscribe((x) => (a = x));
    http.expectOne('/nepal/lending/appraisals/81').flush({
      loanId: 81,
      amount: 300000,
      required: true,
      editable: true,
      form: [{ code: 'CAPACITY', label: 'Capacity to pay', good: 5, ok: 3, weak: 1, lines: [{ code: 'CAPACITY_1' }] }],
      answers: { CAPACITY_1: 'GOOD' },
      result: { score: 5, areas: { CAPACITY: 5 }, unanswered: ['CAPACITY_2'], problems: [] },
      valuations: [{ id: 3, landValue: 900000, valuer: { id: 2, name: 'Hari' } }]
    });

    expect(a.form[0].lines[0].label).toBe('CAPACITY_1');
    expect(a.result.band).toBeNull();
    expect(a.result.maxLoan).toBeNull();
    expect(a.projectCost).toBeNull();
    expect(a.recommended).toBeNull();
    expect(a.hold).toBe(false);
    expect(a.valuations[0].houseValue).toBeNull();
    expect(a.valuations[0].valuer.name).toBe('Hari');
  });

  it('saves the answers, clearing a line with null, and removes a valuation with its reason', () => {
    service
      .save(81, { answers: { CAPACITY_1: 'OK', CAPACITY_2: null }, projectCost: 500000, purpose: null, opinion: null })
      .subscribe();
    const put = http.expectOne('/nepal/lending/appraisals/81');
    expect(put.request.method).toBe('PUT');
    expect(put.request.body.answers).toEqual({ CAPACITY_1: 'OK', CAPACITY_2: null });
    put.flush({ loanId: 81 });

    service.removeValuation(81, 3, 'Valued twice').subscribe();
    const remove = http.expectOne('/nepal/lending/appraisals/81/valuations/3/remove');
    expect(remove.request.method).toBe('POST');
    expect(remove.request.body).toEqual({ reason: 'Valued twice' });
    remove.flush({ loanId: 81 });
  });

  it('holds, releases and insures a valuation with the bodies the backend expects', () => {
    service.hold(81, 5, { kind: 'MORTGAGE', reference: 'LAND-OFFICE-001', heldOn: '2026-11-20' }).subscribe();
    const hold = http.expectOne('/nepal/lending/appraisals/81/valuations/5/hold');
    expect(hold.request.method).toBe('POST');
    expect(hold.request.body).toEqual({ kind: 'MORTGAGE', reference: 'LAND-OFFICE-001', heldOn: '2026-11-20' });
    hold.flush({ loanId: 81 });

    service.release(81, 5, { releasedOn: '2027-11-20', note: null }).subscribe();
    const release = http.expectOne('/nepal/lending/appraisals/81/valuations/5/release');
    expect(release.request.method).toBe('POST');
    expect(release.request.body).toEqual({ releasedOn: '2027-11-20', note: null });
    release.flush({ loanId: 81 });

    service.insure(81, 5, { insurer: 'Nepal Insurance', policyNo: 'NI-2026-001', expiresOn: '2027-11-19' }).subscribe();
    const insure = http.expectOne('/nepal/lending/appraisals/81/valuations/5/insurance');
    expect(insure.request.method).toBe('PUT');
    expect(insure.request.body).toEqual({
      insurer: 'Nepal Insurance',
      policyNo: 'NI-2026-001',
      expiresOn: '2027-11-19'
    });
    insure.flush({ loanId: 81 });
  });
});

describe('the security of a valuation', () => {
  const valuation = (v: Partial<Valuation>): Valuation =>
    withNulls({ valuations: [{ id: 5, ...v } as Valuation] }).valuations[0];

  it('reads a valuation with nothing recorded yet as nulls', () => {
    const v = valuation({ holdExpected: 'HOLD' });
    expect(v.holdExpected).toBe('HOLD');
    expect(v.holdKind).toBeNull();
    expect(v.releasedOn).toBeNull();
    expect(v.insuranceExpiresOn).toBeNull();
  });

  it('is held once the loan is approved or active, and released only once it is finished', () => {
    const free = valuation({});
    const held = valuation({ holdKind: 'HOLD', heldOn: '2026-11-20' });
    expect(securityActions(free, 200)).toEqual({ hold: true, release: false, insure: true });
    expect(securityActions(free, 100).hold).toBe(false);
    expect(securityActions(held, 300)).toEqual({ hold: false, release: false, insure: true });
    expect(securityActions(held, 600)).toEqual({ hold: false, release: true, insure: false });
    expect(securityActions(held, 100).release).toBe(true);
    expect(securityActions(held, 601).release).toBe(false);
  });

  it('is never held again once released', () => {
    const released = valuation({ holdKind: 'HOLD', heldOn: '2026-11-20', releasedOn: '2027-11-20' });
    expect(securityActions(released, 300)).toEqual({ hold: false, release: false, insure: true });
  });

  it('leaves the decision to the backend when the loan status is not known', () => {
    expect(securityActions(valuation({}), null)).toEqual({ hold: true, release: false, insure: true });
  });

  it('shows the hold card after approval, and while a property is still held after an undone approval', () => {
    const held = valuation({ holdKind: 'HOLD', heldOn: '2026-11-20' });
    const released = valuation({ holdKind: 'HOLD', heldOn: '2026-11-20', releasedOn: '2026-12-01' });
    const appraisal = (editable: boolean, valuations: Valuation[]) => withNulls({ editable, valuations });
    expect(securitiesShown(appraisal(false, [valuation({})]))).toBe(true);
    expect(securitiesShown(appraisal(false, []))).toBe(false);
    expect(securitiesShown(appraisal(true, [valuation({})]))).toBe(false);
    expect(securitiesShown(appraisal(true, [held]))).toBe(true);
    // released after an undone approval: the card stays, with "Released" and the insurance (fineract-dbug#436 QA)
    expect(securitiesShown(appraisal(true, [released]))).toBe(true);
    expect(securitiesShown(appraisal(true, [valuation({ insurancePolicyNo: 'P-1' })]))).toBe(true);
  });

  it('takes today from the business date, and the computer date when none is stored', () => {
    expect(businessToday(new Date(2026, 11, 5, 15, 30)).format('YYYY-MM-DD HH:mm')).toBe('2026-12-05 00:00');
    const now = moment().format('YYYY-MM-DD');
    expect(businessToday(null).format('YYYY-MM-DD')).toBe(now);
    expect(businessToday(new Date(NaN)).format('YYYY-MM-DD')).toBe(now);
  });

  it('counts insurance that ends today as expired', () => {
    expect(insuranceExpired(valuation({ insuranceExpiresOn: '2026-12-07' }), '2026-12-07')).toBe(true);
    expect(insuranceExpired(valuation({ insuranceExpiresOn: '2026-12-08' }), '2026-12-07')).toBe(false);
    expect(insuranceExpired(valuation({}), '2026-12-07')).toBe(false);
  });

  it('takes the approval day from the newest Fineract approval in the history', () => {
    const h = (action: string, on: string, source: 'FINERACT' | 'FILE' = 'FINERACT') => ({
      on,
      at: null as string | null,
      source,
      action,
      itemCode: null as string | null,
      detail: null as string | null,
      userId: null as number | null,
      userName: null as string | null
    });
    expect(approvedOn([])).toBeNull();
    expect(approvedOn([h('SUBMITTED', '2026-11-01')])).toBeNull();
    // approved, undone, approved again: the newest counts
    expect(
      approvedOn([
        h('APPROVED', '2026-11-10'),
        h('APPROVED', '2026-11-18'),
        h('APPROVED', '2026-12-01', 'FILE')
      ])
    ).toBe('2026-11-18');
  });

  it("reads the server's reason from a refusal, or none", () => {
    const refusal = (error: unknown, status = 403) => new HttpErrorResponse({ status, error });
    expect(refusalText(refusal({ errors: [{ defaultUserMessage: 'No.' }], defaultUserMessage: 'Top.' }))).toBe('No.');
    expect(refusalText(refusal({ defaultUserMessage: 'Top.' }))).toBe('Top.');
    expect(refusalText(refusal('<html>bad gateway</html>', 502))).toBeNull();
    expect(refusalText(new Error('x'))).toBeNull();
  });

  it("says payout waits for the hold and insurance only while today's policy switches it on (fineract-dbug#436 QA)", () => {
    const view = (payout: unknown) => ({ policy: { payout } }) as never;
    expect(payoutWaitsForSecurity(view({ securityRequired: true }))).toBe(true);
    expect(payoutWaitsForSecurity(view({ securityRequired: false }))).toBe(false);
    // a policy saved before the setting existed, or none read: payouts are not stopped
    expect(payoutWaitsForSecurity(view(undefined))).toBe(false);
    expect(payoutWaitsForSecurity(null)).toBe(false);
  });
});
