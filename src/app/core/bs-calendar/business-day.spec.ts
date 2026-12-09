/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import moment from 'moment';
import { businessDay } from './business-day';

describe('businessDay (fineract-dbug#481)', () => {
  const today = () => moment().format('YYYY-MM-DD');
  const stale = new Date(2026, 8, 5, 10, 30);
  const day = (businessDateConfig: unknown, businessDate: Date | null) =>
    businessDay({ businessDate, businessDateConfig } as never).format('YYYY-MM-DD HH:mm');

  it('business date off with a stale date left behind: today', () => {
    expect(day('false', stale)).toBe(`${today()} 00:00`);
    expect(day(false, stale)).toBe(`${today()} 00:00`);
  });

  it('the setting never read (nothing stored): today', () => {
    expect(day(null, stale)).toBe(`${today()} 00:00`);
  });

  it('business date on: the stored date, at the start of the day', () => {
    expect(day('true', stale)).toBe('2026-09-05 00:00');
    expect(day(true, stale)).toBe('2026-09-05 00:00');
  });

  it('business date on but the stored date missing or invalid: today, never an invalid date', () => {
    expect(day('true', null)).toBe(`${today()} 00:00`);
    expect(day('true', new Date(NaN))).toBe(`${today()} 00:00`);
  });
});
