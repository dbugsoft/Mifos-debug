/**
 * Other words staff use for a page, keyed by its path (fineract-dbug #497, ADR-0078): romanised Nepali,
 * Nepali and everyday names. A starting list, to be grown from what staff actually type.
 * `page-index.spec.ts` fails when a path here is no longer a page.
 */
export const EXTRA_WORDS: Record<string, string[]> = {
  '/products/loan-products': [
    'rin',
    'ऋण',
    'karja',
    'कर्जा',
    'loan scheme'
  ],
  '/products/saving-products': [
    'bachat',
    'बचत',
    'savings scheme'
  ],
  '/products/fixed-deposit-products': [
    'fd',
    'muddati',
    'मुद्दती'
  ],
  '/products/recurring-deposit-products': [
    'rd',
    'masik bachat',
    'मासिक बचत'
  ],
  '/products/share-products': [
    'sheyar',
    'सेयर'
  ],
  '/products/charges': [
    'fee',
    'shulka',
    'शुल्क',
    'penalty',
    'jarimana',
    'जरिवाना'
  ],
  '/quick-deposit': [
    'jamma',
    'जम्मा',
    'cash in'
  ],
  '/quick-withdraw': [
    'jhikne',
    'झिक्ने',
    'cash out'
  ],
  '/accounting/closing-entries': [
    'day end',
    'day close',
    'closure',
    'month end'
  ],
  '/accounting/journal-entries/create': [
    'voucher',
    'bhauchar',
    'भौचर'
  ],
  '/accounting/chart-of-accounts': [
    'coa',
    'ledger',
    'khata',
    'खाता',
    'gl'
  ],
  '/organization/offices': [
    'branch',
    'shakha',
    'शाखा'
  ],
  '/organization/employees': [
    'staff',
    'karmachari',
    'कर्मचारी'
  ],
  '/organization/holidays': [
    'bida',
    'बिदा',
    'leave day'
  ],
  '/appusers': [
    'login',
    'staff user',
    'password'
  ],
  '/members/create': [
    'new member',
    'sadasya',
    'सदस्य',
    'add member'
  ],
  '/lending/new': [
    'loan application',
    'rin aawedan',
    'ऋण आवेदन'
  ]
};
