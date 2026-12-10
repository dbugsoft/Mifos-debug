import { describe, it, expect } from '@jest/globals';
import { navSections } from 'app/core/shell/sidenav/nav-items';
import { ROUTE_PAGES } from './page-index/pages.generated';
import {
  PalettePage,
  PageTexts,
  buildPages,
  canOpen,
  complianceShows,
  nearlySame,
  normalize,
  score
} from './palette-pages';
import { englishOf } from './command-palette.component';

const pages = buildPages(navSections, ROUTE_PAGES);

/** English texts, as the palette builds them with no translations loaded. */
function texts(page: PalettePage): PageTexts {
  return { name: englishOf(page.label), english: englishOf(page.label), trail: page.trail.map(englishOf).join(' ') };
}

/** Paths of the best pages for a query, best first. */
function top(query: string, count = 3): string[] {
  return pages
    .map((p) => ({ p, s: score(query, p, texts(p)) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, count)
    .map((x) => x.p.path);
}

describe('buildPages', () => {
  it('holds the menu pages and the route pages once each', () => {
    const paths = pages.map((p) => p.path);
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toContain('/quick-deposit');
    expect(paths).toContain('/products/loan-products');
    expect(paths).toContain('/products/loan-products/create');
  });

  it('keeps the menu label and permission for a menu page', () => {
    const deposit = pages.find((p) => p.path === '/quick-deposit');
    expect(deposit.label).toBe('labels.menus.Quick Deposit');
    expect(deposit.permission).toBe('DEPOSIT_SAVINGSACCOUNT');
  });

  it('gives a route page the permission of the nearest menu page above it', () => {
    const loanProducts = pages.find((p) => p.path === '/products/loan-products');
    expect(loanProducts.permission).toBe('READ_PRODUCT');
    expect(loanProducts.trail).toEqual(['Products']);
  });

  it('gives a page the icon of its sidebar module, and a route page the icon of the menu page above it', () => {
    const accounting = navSections.flatMap((s) => s.items).find((m) => m.label === 'labels.menus.Accounting');
    const coa = pages.find((p) => p.path === '/accounting/chart-of-accounts');
    expect(coa.icon).toBe(accounting.icon);
    const loanProducts = pages.find((p) => p.path === '/products/loan-products');
    expect(loanProducts.icon).toBe(pages.find((p) => p.path === '/products').icon);
    expect(pages.every((p) => typeof p.icon === 'string' && p.icon !== '')).toBe(true);
  });

  it('leaves out pages that need an id', () => {
    expect(pages.some((p) => p.path.includes(':'))).toBe(false);
  });
});

describe('complianceShows', () => {
  const compliance = pages.filter((p) => p.path === '/compliance' || p.path.startsWith('/compliance/'));
  const shown = (permissions: string[], showMenu = true) =>
    compliance.filter((p) => complianceShows(p, { showMenu, permissions })).map((p) => p.path);

  it('marks every Compliance page, from the menu or the routes, and no other', () => {
    expect(compliance.length).toBeGreaterThan(5);
    expect(compliance.every((p) => p.compliance)).toBe(true);
    expect(pages.filter((p) => p.compliance).length).toBe(compliance.length);
  });

  it('hides Compliance pages from an admin the menu hides them from, as ALL_FUNCTIONS is not enough', () => {
    expect(shown(['ALL_FUNCTIONS'])).toEqual([]);
    expect(shown(['READ_AMLCOMPLIANCE'], false)).toEqual([]);
  });

  it('shows a Compliance page when its permission is held by name and the menu is offered', () => {
    expect(shown(['READ_AMLCOMPLIANCE'])).toContain('/compliance/alerts');
  });

  it('leaves other pages alone', () => {
    const deposit = pages.find((p) => p.path === '/quick-deposit');
    expect(complianceShows(deposit, { showMenu: false, permissions: [] })).toBe(true);
  });
});

describe('canOpen', () => {
  const page = (permission?: string | string[]): PalettePage => ({
    path: '/x',
    label: 'X',
    trail: [],
    words: [],
    icon: 'description',
    permission
  });

  it('opens everything when permissions are not checked', () => {
    expect(canOpen(page('READ_LOAN'), [], false)).toBe(true);
  });

  it('opens a page with no permission for everyone', () => {
    expect(canOpen(page(), [], true)).toBe(true);
  });

  it('needs one of the permissions, or ALL_FUNCTIONS', () => {
    expect(
      canOpen(
        page([
          'A',
          'B'
        ]),
        ['B'],
        true
      )
    ).toBe(true);
    expect(canOpen(page('A'), ['B'], true)).toBe(false);
    expect(canOpen(page('A'), ['ALL_FUNCTIONS'], true)).toBe(true);
  });

  it('lets ALL_FUNCTIONS_READ open READ_ pages only', () => {
    expect(canOpen(page('READ_LOAN'), ['ALL_FUNCTIONS_READ'], true)).toBe(true);
    expect(canOpen(page('CREATE_LOAN'), ['ALL_FUNCTIONS_READ'], true)).toBe(false);
  });
});

describe('matching', () => {
  it('normalizes case, accents and punctuation, and keeps Nepali', () => {
    expect(normalize('  Loan-Products! ')).toBe('loan products');
    expect(normalize('Café')).toBe('cafe');
    expect(normalize('ऋण उत्पादन')).toBe('ऋण उत्पादन');
  });

  it('allows one wrong, missing or extra letter, or two swapped', () => {
    expect(nearlySame('prodcts', 'products')).toBe(true);
    expect(nearlySame('lona', 'loan')).toBe(true);
    expect(nearlySame('lnoa', 'loan')).toBe(false);
  });

  it('finds Loan Products from part of its name, first', () => {
    expect(top('loan prod')[0]).toBe('/products/loan-products');
  });

  it('finds a create page by verb, and "new" means create', () => {
    expect(top('create loan product')[0]).toBe('/products/loan-products/create');
    expect(top('new loan product')[0]).toBe('/products/loan-products/create');
  });

  it('forgives a typo', () => {
    expect(top('charegs')).toContain('/products/charges');
  });

  it('finds a page by the words staff use', () => {
    expect(top('rin')[0]).toBe('/products/loan-products');
    expect(top('ऋण')[0]).toBe('/products/loan-products');
    expect(top('branch')).toContain('/organization/offices');
  });

  it('finds nothing for words that fit no page', () => {
    expect(top('zzzz')).toEqual([]);
  });
});
