/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { amountRange, outsideRange, rangeWords, refusedRange } from './amount-range';

describe('rangeWords', () => {
  const t = (key: string, params: any) => `${key} ${params.min} ${params.max}`;

  it('says both ends, or only the end the product sets, grouped in lakh and crore', () => {
    expect(rangeWords({ min: 50000, max: 3000000 }, t)).toBe('lending.apply.amountBetween 50,000 30,00,000');
    expect(rangeWords({ min: null, max: 3000000 }, t)).toBe('lending.apply.amountAtMost – 30,00,000');
    expect(rangeWords({ min: 50000, max: null }, t)).toBe('lending.apply.amountAtLeast 50,000 –');
  });
});

describe('amountRange', () => {
  it("reads the product's lowest and highest amount from the template", () => {
    expect(amountRange({ product: { minPrincipal: 50000, maxPrincipal: 3000000 } })).toEqual({
      min: 50000,
      max: 3000000
    });
    expect(amountRange({ product: { maxPrincipal: 3000000 } })).toEqual({ min: null, max: 3000000 });
    expect(amountRange({ product: {} })).toBeNull();
    expect(amountRange(null)).toBeNull();
  });

  it('leaves a borrower-cycle product to Fineract, whose cycle range may be wider than the base one', () => {
    expect(amountRange({ product: { useBorrowerCycle: true, minPrincipal: 50000, maxPrincipal: 3000000 } })).toBeNull();
  });
});

describe('outsideRange', () => {
  const range = { min: 50000, max: 3000000 };

  it('names the range when the amount is below or above it, and nothing when it fits', () => {
    expect(outsideRange(21100000, range)).toBe(range);
    expect(outsideRange(49999, range)).toBe(range);
    expect(outsideRange(50000, range)).toBeNull();
    expect(outsideRange(3000000, range)).toBeNull();
    expect(outsideRange(null, range)).toBeNull();
    expect(outsideRange(21100000, null)).toBeNull();
    expect(outsideRange(21100000, { min: null, max: 3000000 })).toEqual({ min: null, max: 3000000 });
    expect(outsideRange(1, { min: null, max: 3000000 })).toBeNull();
  });
});

describe('refusedRange', () => {
  // As Fineract 1.x answers calculateLoanSchedule for 2,11,00,000 on a 50,000 to 30,00,000 product (#506).
  const refusal = {
    error: {
      errors: [
        {
          userMessageGlobalisationCode: 'validation.msg.loan.principal.amount.is.not.within.min.max.range',
          defaultUserMessage: 'The parameter `principal` amount 2.11E+7 must be between 50000.00 and 3000000.00 .',
          parameterName: 'principal',
          args: [
            { value: 2.11e7 },
            { value: 50000.0 },
            { value: 3000000.0 }
          ]
        }
      ]
    }
  };

  it("takes the product's range from Fineract's out-of-range refusal", () => {
    expect(refusedRange(refusal)).toEqual({ min: 50000, max: 3000000 });
  });

  it('is null for any other refusal', () => {
    expect(
      refusedRange({ error: { errors: [{ userMessageGlobalisationCode: 'validation.msg.loan.term.invalid' }] } })
    ).toBeNull();
    expect(refusedRange({ status: 0 })).toBeNull();
  });
});
