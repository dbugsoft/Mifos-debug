/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { describe, it, expect } from '@jest/globals';
import { addComputedFields, amountInWords, annexNumberOf } from './template-computed-fields';

/** Knows one date, as the BS calendar knows only its own table. */
const toBs = (date: unknown) =>
  JSON.stringify(date) === '[2026,11,18]' || date === '2026-11-18' ? '3 Mangsir 2083' : '';

describe('amountInWords', () => {
  it('spells rupees in Nepali, grouping by हजार, लाख and करोड', () => {
    expect(amountInWords(0)).toBe('शून्य रुपैयाँ मात्र');
    expect(amountInWords(21)).toBe('एक्काइस रुपैयाँ मात्र');
    expect(amountInWords(99)).toBe('उनान्सय रुपैयाँ मात्र');
    expect(amountInWords(100)).toBe('एक सय रुपैयाँ मात्र');
    expect(amountInWords(1234)).toBe('एक हजार दुई सय चौँतीस रुपैयाँ मात्र');
    expect(amountInWords(150000)).toBe('एक लाख पचास हजार रुपैयाँ मात्र');
    expect(amountInWords(10000000)).toBe('एक करोड रुपैयाँ मात्र');
    expect(amountInWords(2505000)).toBe('पच्चीस लाख पाँच हजार रुपैयाँ मात्र');
    expect(amountInWords(1500000000)).toBe('एक सय पचास करोड रुपैयाँ मात्र');
  });

  it('adds paisa, rounded to the paisa', () => {
    expect(amountInWords(1234.5)).toBe('एक हजार दुई सय चौँतीस रुपैयाँ पचास पैसा मात्र');
    expect(amountInWords(9.999)).toBe('दश रुपैयाँ मात्र');
  });

  it('gives nothing for no amount, a negative one or not a number', () => {
    expect(amountInWords(null)).toBe('');
    expect(amountInWords(undefined)).toBe('');
    expect(amountInWords(-5)).toBe('');
    expect(amountInWords(NaN)).toBe('');
  });
});

describe('addComputedFields', () => {
  it('adds a BS date beside each date, at any depth, and keeps the AD one', () => {
    const values: any = {
      loan: {
        timeline: { submittedOnDate: [
            2026,
            11,
            18
          ] },
        repaymentSchedule: { periods: [{ dueDate: [
                2026,
                11,
                18
              ] }] }
      },
      appraisal: { valuations: [{ valuedOn: '2026-11-18' }] }
    };
    addComputedFields(values, toBs);
    expect(values.loan.timeline.submittedOnDate).toEqual([
      2026,
      11,
      18
    ]);
    expect(values.loan.timeline.submittedOnDateBs).toBe('3 Mangsir 2083');
    expect(values.loan.repaymentSchedule.periods[0].dueDateBs).toBe('3 Mangsir 2083');
    expect(values.appraisal.valuations[0].valuedOnBs).toBe('3 Mangsir 2083');
  });

  it('treats dateOfBirth as a date and adds the AD date in one piece', () => {
    const values: any = { client: { dateOfBirth: [
          2026,
          11,
          18
        ], dateFormat: 'dd MMMM yyyy', activationDate: [
          2026,
          1,
          5
        ] } };
    addComputedFields(values, toBs);
    expect(values.client.dateOfBirthBs).toBe('3 Mangsir 2083');
    expect(values.client.dateOfBirthAd).toBe('2026-11-18');
    expect(values.client.activationDateAd).toBe('2026-01-05');
    expect('dateFormatBs' in values.client).toBe(false);
    expect('dateFormatAd' in values.client).toBe(false);
  });

  it('adds no BS date for an empty, invalid or out-of-calendar date', () => {
    const values: any = { loan: { closedOnDate: null, a: { expectedMaturityDate: 'not a date' }, b: { dueDate: [
            1900,
            1,
            1
          ] } } };
    addComputedFields(values, toBs);
    expect('closedOnDateBs' in values.loan).toBe(false);
    expect('expectedMaturityDateBs' in values.loan.a).toBe(false);
    expect('dueDateBs' in values.loan.b).toBe(false);
  });

  it('adds amounts in words beside numeric amounts only', () => {
    const values: any = {
      loan: {
        principal: 500000,
        approvedPrincipal: 150000,
        loanId: 7,
        accountNo: '000000007',
        status: { value: 'Active' }
      },
      appraisal: { result: { maxLoan: 100 } }
    };
    addComputedFields(values, toBs);
    expect(values.loan.principalInWords).toBe('पाँच लाख रुपैयाँ मात्र');
    expect(values.loan.approvedPrincipalInWords).toBe('एक लाख पचास हजार रुपैयाँ मात्र');
    expect(values.appraisal.result.maxLoanInWords).toBe('एक सय रुपैयाँ मात्र');
    expect('loanIdInWords' in values.loan).toBe(false);
    expect('valueInWords' in values.loan.status).toBe(false);
  });

  it('never overwrites what a mapper returned', () => {
    const values: any = {
      loan: { principal: 500000, principalInWords: 'from the server', dueDate: [
          2026,
          11,
          18
        ], dueDateBs: 'kept' },
      appraisal: { result: { score: 72 } },
      fiveCTotal: 'mine'
    };
    addComputedFields(values, toBs);
    expect(values.loan.principalInWords).toBe('from the server');
    expect(values.loan.dueDateBs).toBe('kept');
    expect(values.fiveCTotal).toBe('mine');
  });

  it("copies the server's 5C score to fiveCTotal, and leaves it out without an appraisal", () => {
    const scored: any = { appraisal: { result: { score: 72.5 } } };
    expect(addComputedFields(scored, toBs).fiveCTotal).toBe(72.5);

    const unscored: any = { appraisal: { result: null } };
    expect('fiveCTotal' in addComputedFields(unscored, toBs)).toBe(false);
    expect('fiveCTotal' in addComputedFields({ loanId: 7 }, toBs)).toBe(false);
  });

  it('reads the 5C score from the appraisal source under any key', () => {
    const appraisal = { result: { score: 64 } };
    expect(addComputedFields({ fiveC: appraisal }, toBs, { appraisal }).fiveCTotal).toBe(64);
  });
});

describe('addComputedFields from sources', () => {
  const relationships = [
    { code: 'FATHER', codeValueId: 11 },
    { code: 'MOTHER', codeValueId: 12 },
    { code: 'SPOUSE', codeValueId: 13 },
    { code: 'PATERNAL_GRANDFATHER', codeValueId: 20 },
    { code: 'GRANDFATHER', codeValueId: 30 },
    { code: 'FATHER_IN_LAW', codeValueId: 40 }
  ];

  it("names family members by the backend's relationship code, even when the cooperative renamed the value", () => {
    const family = [
      { firstName: 'Ram', lastName: 'Basnet', relationshipId: 30, relationship: 'Grandfather' },
      { firstName: 'Bhim', middleName: 'Bahadur', lastName: 'Basnet', relationshipId: 20, relationship: 'बाजे' },
      { firstName: 'Hari', lastName: 'Basnet', relationshipId: 11, relationship: 'बुबा' },
      { firstName: 'Gita', lastName: 'Basnet', relationshipId: 13, relationship: 'Wife' }
    ];
    const values: any = {};
    addComputedFields(values, toBs, { family, relationships });
    expect(values.grandfatherName).toBe('Bhim Bahadur Basnet');
    expect(values.fatherName).toBe('Hari Basnet');
    expect(values.spouseName).toBe('Gita Basnet');
    expect(values.familyCount).toBe(4);
    expect('motherName' in values).toBe(false);
    expect(family.map((m: any) => m.sn)).toEqual([
      1,
      2,
      3,
      4
    ]);
  });

  it('falls back to the default relationship names without the relationship list', () => {
    const family = [
      { firstName: 'Ram', lastName: 'Basnet', relationship: 'Grandfather' },
      { firstName: 'Shyam', lastName: 'Thapa', relationship: ' Father-in-law ' }
    ];
    const values: any = {};
    addComputedFields(values, toBs, { family });
    expect(values.grandfatherName).toBe('Ram Basnet');
    expect(values.fatherInLawName).toBe('Shyam Thapa');
  });

  it('builds address lines from the permanent and temporary addresses', () => {
    const address = [
      {
        addressType: 'TEMPORARY',
        localLevelNameNp: 'ललितपुर महानगरपालिका',
        wardNo: 3,
        tole: null,
        districtNameNp: 'ललितपुर'
      },
      {
        addressType: 'PERMANENT',
        localLevelNameNp: 'काठमाडौं महानगरपालिका',
        wardNo: 5,
        tole: 'ठमेल',
        districtNameNp: 'काठमाडौं'
      }
    ];
    const values: any = {};
    addComputedFields(values, toBs, { address });
    expect(values.addressLine).toBe('काठमाडौं महानगरपालिका वडा नं. 5, ठमेल, काठमाडौं');
    expect(values.temporaryAddressLine).toBe('ललितपुर महानगरपालिका वडा नं. 3, ललितपुर');
  });

  it('names and numbers guarantors and valuations, and finds the head office', () => {
    const loan = { guarantors: [{ firstname: 'Ram', lastname: 'K' }] };
    const appraisal = { valuations: [
        { ownerName: 'A' },
        { ownerName: 'B' }
      ] };
    const offices = [
      { id: 2, name: 'Branch', parentId: 1 },
      { id: 1, name: 'Head Office' }
    ];
    const values: any = {};
    addComputedFields(values, toBs, { loan, appraisal, offices });
    expect(loan.guarantors[0]).toMatchObject({ fullName: 'Ram K', sn: 1 });
    expect(appraisal.valuations.map((v: any) => v.sn)).toEqual([
      1,
      2
    ]);
    expect(values.headOfficeName).toBe('Head Office');
  });

  it('adds nothing for missing or broken sources', () => {
    const values: any = { loanId: 7 };
    addComputedFields(values, toBs, { family: null, address: {}, loan: {}, offices: 'x', relationships: 5 });
    expect(values).toEqual({ loanId: 7 });
    const empty: any = {};
    addComputedFields(empty, toBs, { family: [], address: [] });
    expect(empty).toEqual({ familyCount: 0 });
  });
});

describe('annexNumberOf', () => {
  it("reads the annex number from the template's name as it is written", () => {
    expect(annexNumberOf('अनुसूची–२ (क) ऋण माग फाराम (अचल सम्पत्ति धितो)')).toBe('२ (क)');
    expect(annexNumberOf('अनुसूची २(क) – ऋण माग फाराम')).toBe('२(क)');
    expect(annexNumberOf('अनुसूची–१० ऋण भुक्तानी तालिका [SL]')).toBe('१०');
    expect(annexNumberOf('अनुसूची-17 (gha) Self declaration')).toBe('17 (gha)');
  });

  it('gives nothing for a name without one', () => {
    expect(annexNumberOf('Loan statement')).toBe('');
    expect(annexNumberOf(null)).toBe('');
  });
});
