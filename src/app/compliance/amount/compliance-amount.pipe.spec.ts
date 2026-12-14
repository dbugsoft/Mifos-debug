/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { ComplianceAmountPipe } from './compliance-amount.pipe';

describe('ComplianceAmountPipe', () => {
  const pipe = new ComplianceAmountPipe();

  it('groups in lakh and crore with two decimals', () => {
    expect(pipe.transform(1000)).toBe('1,000.00');
    expect(pipe.transform(106000)).toBe('1,06,000.00');
    expect(pipe.transform(1060000)).toBe('10,60,000.00');
    expect(pipe.transform(10000000)).toBe('1,00,00,000.00');
  });

  it('keeps two decimals, rounding the third', () => {
    expect(pipe.transform(1060000.5)).toBe('10,60,000.50');
    expect(pipe.transform(1234.567)).toBe('1,234.57');
    expect(pipe.transform('1060000.25')).toBe('10,60,000.25');
  });

  it('shows zero and negative amounts', () => {
    expect(pipe.transform(0)).toBe('0.00');
    expect(pipe.transform(-1060000)).toBe('-10,60,000.00');
  });

  it('shows nothing for an empty amount', () => {
    expect(pipe.transform(null)).toBe('');
    expect(pipe.transform(undefined)).toBe('');
    expect(pipe.transform('')).toBe('');
    expect(pipe.transform('abc')).toBe('');
  });
});
