/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { Pipe, PipeTransform } from '@angular/core';

/** Lakh and crore grouping, always two decimals: 10,60,000.00 and 1,00,00,000.00. */
const AMOUNT = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * A compliance amount the way Nepali staff read it (fineract-dbug #530). Used on the compliance screens in place of
 * Mifos's formatNumber, which groups the en-US way (1,060,000.00). Empty or not a number shows nothing.
 */
@Pipe({ name: 'complianceAmount' })
export class ComplianceAmountPipe implements PipeTransform {
  transform(value: number | string | null | undefined): string {
    if (value === null || value === undefined || value === '') {
      return '';
    }
    const n = Number(value);
    return Number.isFinite(n) ? AMOUNT.format(n) : '';
  }
}
