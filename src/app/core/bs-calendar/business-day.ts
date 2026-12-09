/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import moment from 'moment';
import { SettingsService } from 'app/settings/settings.service';

/**
 * "Today" as Fineract counts it (fineract-dbug#481): the business date, but only while the business-date setting is
 * on and the stored date is valid; the computer's date otherwise, at the start of the day.
 *
 * Mifos keeps the business date in localStorage and only the footer refreshes it, and only while the setting is on, so
 * after the setting is turned off the old date stays behind (production sent 5 Sep 2026 three months later). The
 * setting is stored as the text 'true' or 'false'.
 */
export function businessDay(settings: Pick<SettingsService, 'businessDate' | 'businessDateConfig'>): moment.Moment {
  const on = String(settings.businessDateConfig) === 'true';
  const stored = on ? moment(settings.businessDate) : null;
  return (stored?.isValid() ? stored : moment()).startOf('day');
}
