/**
 * The command palette's pages and how a query finds them (fineract-dbug #497, ADR-0078).
 * Pure functions: no Angular, so the rules are tested on their own.
 */
import type { NavSection } from 'app/core/shell/sidenav/nav-items';
import type { ComplianceAccess } from 'app/compliance/compliance.models';
import { EXTRA_WORDS } from './extra-words';

/** A page the palette can open. */
export interface PalettePage {
  /** Router path, starting with `/`. */
  path: string;
  /** Translation key (menu pages) or English title (route pages). */
  label: string;
  /** Labels of the places above it, outermost first (translation keys or English). */
  trail: string[];
  /** Permission(s) to open it, any one is enough. Undefined means everyone. */
  permission?: string | string[];
  /** Other words staff use for it. */
  words: string[];
  /** A Compliance page: shown only as the menu shows it (fineract-dbug ADR 0036). */
  compliance?: boolean;
  /** Material Symbols icon of its sidebar module, so a result looks like its menu entry. */
  icon: string;
}

/** Icon for a page the sidebar does not hold. */
export const DEFAULT_ICON = 'description';

/** A route page from `pages.generated.json`. */
export interface RoutePage {
  path: string;
  title: string;
  trail: string[];
}

function pathOf(path: any[]): string {
  return ('/' + path.join('/')).replace(/\/+/g, '/');
}

/**
 * Menu pages first (their labels are translated and they carry permissions), then every route page the
 * menu does not hold. A route page takes the permission of the nearest menu page above it.
 */
export function buildPages(sections: NavSection[], routes: RoutePage[]): PalettePage[] {
  const pages = new Map<string, PalettePage>();
  for (const section of sections) {
    for (const item of section.items) {
      if (item.path) {
        const path = pathOf(item.path);
        pages.set(path, {
          path,
          label: item.label,
          trail: [],
          permission: item.permission,
          words: [],
          compliance: item.compliance,
          icon: item.icon
        });
      }
      for (const child of item.children ?? []) {
        const path = pathOf(child.path);
        if (!pages.has(path)) {
          pages.set(path, {
            path,
            label: child.label,
            trail: [item.label],
            permission: child.permission,
            words: [],
            compliance: item.compliance,
            icon: item.icon
          });
        }
      }
    }
  }
  const menu = [...pages.values()];
  for (const route of routes) {
    if (pages.has(route.path)) continue;
    const parent = menu
      .filter((m) => route.path.startsWith(m.path + '/'))
      .sort((a, b) => b.path.length - a.path.length)[0];
    pages.set(route.path, {
      path: route.path,
      label: route.title,
      trail: route.trail,
      // shortcut: a page below a menu page takes that page's permission, which can be wider than its own;
      // the server still refuses the call. Upgrade when Mifos routes carry their own permissions.
      permission: parent?.permission,
      words: [],
      compliance: parent?.compliance || route.path === '/compliance' || route.path.startsWith('/compliance/'),
      icon: parent?.icon ?? DEFAULT_ICON
    });
  }
  for (const page of pages.values()) {
    page.words = EXTRA_WORDS[page.path] ?? [];
  }
  return [...pages.values()];
}

/**
 * Same rule as Mifos's `mifosxHasPermission` (has-permission.directive.ts); `permission.spec.ts` checks the
 * two agree, so a change there fails a test here.
 */
export function canOpen(page: PalettePage, userPermissions: string[], rbacEnabled: boolean): boolean {
  if (!rbacEnabled || page.permission === undefined || userPermissions.includes('ALL_FUNCTIONS')) return true;
  const wanted = typeof page.permission === 'string' ? [page.permission] : page.permission;
  return wanted.some((p) => {
    const name = p.trim();
    if (name === '') return false;
    return (
      (name.startsWith('READ_') && userPermissions.includes('ALL_FUNCTIONS_READ')) || userPermissions.includes(name)
    );
  });
}

/**
 * Whether a Compliance page may be listed at all: as the menu does, only when the access answer offers the
 * menu and one of the page's permissions is held by name (ALL_FUNCTIONS is not enough). Other pages: always.
 */
export function complianceShows(
  page: PalettePage,
  access: Pick<ComplianceAccess, 'showMenu' | 'permissions'>
): boolean {
  if (!page.compliance) return true;
  if (!access.showMenu) return false;
  if (page.permission === undefined) return true;
  const held = access.permissions ?? [];
  return [page.permission].flat().some((p) => held.includes(p));
}

/** Lower case, no accents or punctuation; Devanagari kept. */
export function normalize(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();
}

/** Words that mean the same in a query. */
const SAME_WORDS: Record<string, string[]> = {
  new: [
    'create',
    'add'
  ],
  create: [
    'new',
    'add'
  ],
  add: [
    'create',
    'new'
  ],
  manage: ['list'],
  savings: ['saving'],
  saving: ['savings']
};

/** True when a and b differ by at most one letter (added, removed or changed) or two letters swapped. */
export function nearlySame(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length === b.length && a[i] === b[j + 1] && a[i + 1] === b[j]) {
      i += 2;
      j += 2;
    } else if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/** How well one query word fits one page word: 3 starts it, 2 inside it, 1 one letter off, 0 not at all. */
function wordScore(query: string, word: string): number {
  if (word.startsWith(query)) return 3;
  if (query.length >= 3 && word.includes(query)) return 2;
  // A typo in a whole word ("prodcts") or in the start of one ("prodc").
  if (query.length >= 4 && (nearlySame(query, word) || nearlySame(query, word.slice(0, query.length)))) return 1;
  return 0;
}

/** The texts a page is found by: its name in the current language and in English, its words and its trail. */
export interface PageTexts {
  name: string;
  english: string;
  trail: string;
}

/**
 * Score of a page for a query, 0 when some query word fits nowhere. Every query word must fit the name,
 * the extra words or the trail; the name counts most.
 */
export function score(query: string, page: PalettePage, texts: PageTexts): number {
  const queryWords = normalize(query)
    .split(' ')
    .filter((w) => w);
  if (queryWords.length === 0) return 0;
  const nameWords = normalize(texts.name + ' ' + texts.english).split(' ');
  const extraWords = page.words.flatMap((w) => normalize(w).split(' '));
  const trailWords = normalize(texts.trail).split(' ');
  let total = 0;
  for (const q of queryWords) {
    const options = [
      q,
      ...(SAME_WORDS[q] ?? [])
    ];
    const best = (words: string[]) => Math.max(0, ...options.flatMap((o) => words.map((w) => wordScore(o, w))));
    const inName = best(nameWords) * 3;
    const inExtra = best(extraWords) * 3;
    const inTrail = best(trailWords);
    const fit = Math.max(inName, inExtra, inTrail);
    if (fit === 0) return 0;
    total += fit;
  }
  const whole = normalize(query);
  if (normalize(texts.name).startsWith(whole) || normalize(texts.english).startsWith(whole)) total += 5;
  if (page.words.some((w) => normalize(w) === whole)) total += 5;
  // Shorter paths are the more general page: "Loan Products" before "Create Loan Product".
  return total - page.path.split('/').length * 0.1;
}
