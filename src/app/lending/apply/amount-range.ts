/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { grouped } from 'app/coop-dashboard/coop-format';

// A loan amount checked against the product's range (fineract-dbug #506), on the New loan panel and the Loan
// calculator: Fineract's own refusal prints a large amount as 2.11E+7, so the range is said in our words.

/** The lowest and highest amount a loan product lends; either end may be unset. */
export interface AmountRange {
  min: number | null;
  max: number | null;
}

/**
 * The lowest and highest amount a product lends, from Fineract's loan template; null when it sets neither, or when the
 * product uses borrower cycles: Fineract then checks the cycle's own range, which may be wider, and its refusal is
 * worded by `refusedRange`.
 */
export function amountRange(template: any): AmountRange | null {
  if (template?.product?.useBorrowerCycle) {
    return null;
  }
  const min = template?.product?.minPrincipal ?? null;
  const max = template?.product?.maxPrincipal ?? null;
  return min == null && max == null ? null : { min, max };
}

/** The range an amount falls outside of, or null when it fits (or nothing is typed yet). */
export function outsideRange(amount: number | null, range: AmountRange | null): AmountRange | null {
  if (amount == null || !range) {
    return null;
  }
  return (range.min != null && amount < range.min) || (range.max != null && amount > range.max) ? range : null;
}

/** The product's range when Fineract refused the amount for being outside it, from the error's numbers; else null. */
export function refusedRange(error: any): AmountRange | null {
  const first = error?.error?.errors?.[0];
  if (!first?.userMessageGlobalisationCode?.endsWith('.principal.amount.is.not.within.min.max.range')) {
    return null;
  }
  const [
    ,
    min,
    max
  ] = (first.args ?? []).map((a: any) => (a?.value == null ? null : Number(a.value)));
  return min == null || max == null ? null : { min, max };
}

/** The range in the user's words, with lakh and crore grouping: both ends, or only the end the product sets. */
export function rangeWords(range: AmountRange, t: (key: string, params: object) => string): string {
  const key = range.min == null ? 'amountAtMost' : range.max == null ? 'amountAtLeast' : 'amountBetween';
  return t(`lending.apply.${key}`, { min: grouped(range.min), max: grouped(range.max) });
}
