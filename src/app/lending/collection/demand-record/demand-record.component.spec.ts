/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { bsMonthOf } from './demand-record.component';

describe('the demand record period', () => {
  /** A calendar where every BS month is Mangsir 2083: 1 Mangsir = 17 Nov 2026, 29 days. */
  const calendar = {
    toBs: () => ({ year: 2083, month: 8, day: 22 }),
    daysInMonth: () => 29,
    toAd: (bs: { day: number }) => new Date(2026, 10, 16 + bs.day)
  };

  it('starts on the BS month the business date falls in', () => {
    expect(bsMonthOf(calendar, new Date(2026, 11, 8))).toEqual({
      from: new Date(2026, 10, 17),
      to: new Date(2026, 11, 15)
    });
  });

  it('falls back to the AD month when the BS calendar has no data for the day', () => {
    const none = { toBs: (): null => null, daysInMonth: (): null => null, toAd: (): null => null };
    expect(bsMonthOf(none, new Date(2026, 11, 8))).toEqual({
      from: new Date(2026, 11, 1),
      to: new Date(2026, 11, 31)
    });
  });
});
