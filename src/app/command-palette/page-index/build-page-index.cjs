/**
 * Builds the command palette's page list from the app's routing files (fineract-dbug #497, ADR-0078).
 *
 * Most Mifos screens are lazy-loaded, so the running app cannot see their routes until they are opened.
 * This script reads the routing files instead and writes `pages.generated.ts`: every route you can open
 * without an id, with its title and the breadcrumbs above it.
 *
 * Run after a Mifos merge or a new screen:  node src/app/command-palette/page-index/build-page-index.cjs
 * `page-index.spec.ts` fails when the committed file is out of date.
 */
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const APP_DIR = path.resolve(__dirname, '..', '..');
const OUT_FILE = path.join(__dirname, 'pages.generated.ts');

function parse(file) {
  return ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
}

function prop(obj, name) {
  return obj.properties.find((p) => ts.isPropertyAssignment(p) && p.name && p.name.getText() === name);
}

function stringValue(node) {
  return node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) ? node.text : undefined;
}

function dataString(obj, key) {
  const data = prop(obj, 'data');
  if (!data || !ts.isObjectLiteralExpression(data.initializer)) return undefined;
  const p = prop(data.initializer, key);
  return p ? stringValue(p.initializer) : undefined;
}

/** Resolves `loadChildren: () => import('./x/x.module')` to the routing files it brings in. */
function routingFilesOf(fromFile, specifier) {
  const base = path.resolve(path.dirname(fromFile), specifier);
  const file = base + '.ts';
  if (!fs.existsSync(file)) return [];
  if (!file.endsWith('.module.ts') || file.endsWith('-routing.module.ts')) return [file];
  const source = parse(file);
  const found = [];
  source.statements.forEach((s) => {
    if (ts.isImportDeclaration(s) && /routing/.test(s.moduleSpecifier.text)) {
      const routing = path.resolve(path.dirname(file), s.moduleSpecifier.text) + '.ts';
      if (fs.existsSync(routing)) found.push(routing);
    }
  });
  return found;
}

function importSpecifier(node) {
  let found;
  const visit = (n) => {
    if (found) return;
    if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword) {
      found = stringValue(n.arguments[0]);
      return;
    }
    ts.forEachChild(n, visit);
  };
  visit(node);
  return found;
}

/** The route arrays a routing file declares: `const routes: Routes = [...]` or `export const x: Routes = [...]`. */
function routeArrays(source) {
  const arrays = [];
  const visit = (n) => {
    if (
      ts.isVariableDeclaration(n) &&
      n.type &&
      /\bRoutes\b|\bRoute\[\]/.test(n.type.getText()) &&
      n.initializer &&
      ts.isArrayLiteralExpression(n.initializer)
    ) {
      arrays.push(n.initializer);
    }
    ts.forEachChild(n, visit);
  };
  visit(source);
  return arrays;
}

/** Route objects in an array, looking through `Route.withShell([...])` and spreads. */
function routeObjects(array) {
  const out = [];
  array.elements.forEach((el) => {
    if (ts.isObjectLiteralExpression(el)) out.push(el);
    else if (ts.isCallExpression(el)) {
      el.arguments.filter(ts.isArrayLiteralExpression).forEach((a) => out.push(...routeObjects(a)));
    }
  });
  return out;
}

function join(prefix, segment) {
  return [
    prefix,
    segment
  ]
    .filter((s) => s)
    .join('/');
}

function canOpen(obj) {
  if (prop(obj, 'component') || prop(obj, 'loadComponent')) return true;
  const children = prop(obj, 'children');
  return (
    !!children &&
    ts.isArrayLiteralExpression(children.initializer) &&
    routeObjects(children.initializer).some(
      (c) => stringValue(prop(c, 'path')?.initializer) === '' && (prop(c, 'component') || prop(c, 'loadComponent'))
    )
  );
}

function walk(file, array, prefix, trail, pages, seen) {
  routeObjects(array).forEach((obj) => {
    const segment = stringValue(prop(obj, 'path')?.initializer);
    if (segment === undefined || segment.includes('*') || prop(obj, 'redirectTo')) return;
    if (segment.split('/').some((s) => s.startsWith(':'))) return;
    const full = join(prefix, segment);
    const title = dataString(obj, 'title');
    const crumb = dataString(obj, 'breadcrumb');
    const here = crumb && segment !== '' ? [
            ...trail,
            crumb
          ] : trail;
    if (title && canOpen(obj) && segment !== '') {
      pages.set('/' + full, { path: '/' + full, title, trail: trail.slice() });
    }
    const children = prop(obj, 'children');
    if (children && ts.isArrayLiteralExpression(children.initializer)) {
      walk(
        file,
        children.initializer,
        full,
        crumb && segment === '' ? [
              ...trail,
              crumb
            ] : here,
        pages,
        seen
      );
    }
    const lazy = prop(obj, 'loadChildren');
    if (lazy) {
      const spec = importSpecifier(lazy.initializer);
      if (spec) {
        routingFilesOf(file, spec).forEach((routing) => {
          const key = routing + '|' + full;
          if (seen.has(key)) return;
          seen.add(key);
          routeArrays(parse(routing)).forEach((a) => walk(routing, a, full, here, pages, seen));
        });
      }
    }
  });
}

function buildPageIndex() {
  const root = path.join(APP_DIR, 'app-routing.module.ts');
  const pages = new Map();
  routeArrays(parse(root)).forEach((a) => walk(root, a, '', [], pages, new Set()));
  return [...pages.values()].sort((a, b) => a.path.localeCompare(b.path));
}

module.exports = { buildPageIndex, OUT_FILE };

async function writePageIndex() {
  const prettier = require('prettier');
  const pages = buildPageIndex();
  const text =
    '// Generated by build-page-index.cjs: do not edit by hand. Run it again after a Mifos merge.\n' +
    "import type { RoutePage } from '../palette-pages';\n\n" +
    `export const ROUTE_PAGES: RoutePage[] = ${JSON.stringify(pages)};\n`;
  const options = await prettier.resolveConfig(OUT_FILE);
  fs.writeFileSync(OUT_FILE, await prettier.format(text, { ...options, filepath: OUT_FILE }));
  console.log(`${pages.length} pages written to ${path.relative(process.cwd(), OUT_FILE)}`);
}

if (require.main === module) {
  writePageIndex();
}
