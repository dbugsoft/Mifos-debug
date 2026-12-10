import { describe, it, expect } from '@jest/globals';
import { navSections } from 'app/core/shell/sidenav/nav-items';
import { ROUTE_PAGES } from './pages.generated';
import { buildPages } from '../palette-pages';
import { EXTRA_WORDS } from '../extra-words';

const { buildPageIndex } = require('./build-page-index.cjs');

describe('command palette page list', () => {
  it('matches the routing files: run build-page-index.cjs again when this fails', () => {
    expect(ROUTE_PAGES).toEqual(buildPageIndex());
  });

  it('still finds the pages staff open most, so a change in how Mifos writes routes is noticed', () => {
    const paths = ROUTE_PAGES.map((p) => p.path);
    expect(paths.length).toBeGreaterThan(100);
    for (const path of [
      '/products/loan-products',
      '/products/loan-products/create',
      '/organization/offices',
      '/system/configurations',
      '/accounting/chart-of-accounts'
    ]) {
      expect(paths).toContain(path);
    }
  });

  it('has every path of the extra words as a page', () => {
    const paths = new Set(buildPages(navSections, ROUTE_PAGES).map((p) => p.path));
    expect(Object.keys(EXTRA_WORDS).filter((path) => !paths.has(path))).toEqual([]);
  });
});
