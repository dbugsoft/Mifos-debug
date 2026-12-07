---
name: coop-build
description: >
  The smallest complete change for the Nepali cooperative system (Fineract
  backend, Mifos frontend), built on what Fineract and Mifos already have, safe
  for the next Fineract or Mifos upgrade, at the lowest token cost. Use on any
  coding task here: building an issue, fixing a bug, refactoring, adding a
  field, screen, table or endpoint. Also when the user says "coop-build", "keep
  it small", "simplest way", or complains about token use or over-building.
  Levels: lite, full (default), ultra.
argument-hint: "[lite|full|ultra]"
---

# Coop build

The best code here is the code Fineract already has. Solve the whole issue with
the least new code, none of it in the way of the next Fineract or Mifos version.
This adds to `.claude/CLAUDE.md`; where the two disagree, `CLAUDE.md` wins.

Adapted from Ponytail (MIT, github.com/DietrichGebert/ponytail).

## When the rules pull apart

In this order: **1. correct** (the books, the members' data, what the issue
asks), **2. upgrade-safe**, **3. small**, **4. cheap in tokens**. A one-line
edit inside a Fineract file loses to thirty lines in our own package: "small"
counts our lines plus every line of Fineract's we changed, and those weigh far
more.

## Before you write

Read the issue and the code it touches. List every place the change must reach:
callers, tests, changelog, permissions, `docs/staff-and-roles.md` (permissions,
second-person steps, people or logins that must exist), the contract in `docs/`, language files,
the frontend issue. That is scope. Extra features are not.

## The smallest complete change

Take the first rung that fully works, and say in one line which rung you took:

1. **Does it need to exist?** Build what the issue asks. Skip options, settings
   and flexibility nobody asked for, and name them in one line.
2. **Does Fineract or Mifos already hold it?** Client identifiers, family
   members, codes and code values, datatables, charges, documents, notes,
   global configuration, reports, roles and permissions, maker-checker, jobs,
   the command pipeline. Use it. Never a second store for the same thing.
3. **Is it already ours?** Grep `org.apache.fineract.nepal`, `np_*` tables,
   `np_setting`, `/v1/nepal/...` endpoints and our Mifos components. When we
   already solved the same kind of problem, follow that pattern, or say plainly
   why this case differs.
4. **Is it fixed upstream?** `apache/fineract` `develop`, `openMF/web-app`
   `dev`. Take that commit **unchanged** and name it in the commit message, so
   the next merge finds the same lines. Never a reworked copy of it. Say what
   was found before writing ours, "nothing upstream" included.
5. **Can data do it?** A code value, a datatable, a configuration row, a
   report or a seed in our own changelog instead of Java or TypeScript.
6. **Otherwise the minimum code**, in our own package or component, with rules
   as small pure functions, joined to Fineract as the next section says.

- Lazy about the solution, never about the change: finish every part the issue
  needs, including what the change breaks.
- No option, setting or "for later" code nobody asked for. A number stays a
  constant until a cooperative needs a different one.
- No wrapper either, with one exception: when our code needs the same Fineract
  internal in more than one place, it goes through one small class of ours, so
  an upgrade is fixed in one place.
- A shortcut with a known limit gets a comment: `shortcut: <the limit>, <when
  to upgrade>`. Never a shortcut on the upgrade rules below.
- Between options of equal size, take the one that is right for old data.

## The house way

New code looks like the code beside it. Before writing, read the file for
the side you are on, and only that one:

- backend: `backend.md` in this skill's folder (shape of a feature, which
  database and connection and changelog, API, permissions, changing
  Fineract's data, errors, caches, jobs, files, settings, tests);
- frontend: `frontend.md` (where our code sits, components, talking to the
  backend, words and look, checks).

When the code beside you does it differently from the file, the code wins:
say so and correct the file.

## Decisions

Every design choice gets an ADR, written in the same session, not afterwards.
The rung taken and the way of joining to Fineract are design choices too.

- **One ADR for one significant decision**, usually one per issue, holding all
  the choices that belong to it. Copy `docs/adr/template.md` to the next
  number from `docs/adr/README.md` and add a line to its index.
- Context, options considered, decision, consequences, follow-up. Weighed for
  the **business** (clerks, cooperatives, support), **security** (who sees
  what, what leaks) and **engineering** (coupling, upgrade cost).
- Status **Proposed** until the user accepts; then **Accepted** with the date.
- When something changes later, the size of the change picks the form, as the
  existing ADRs do:
  - a detail worked out differently while building: the same ADR, a dated
    note below, status `Accepted, amended at implementation`;
  - something added to a decision that stands: `## Addendum (date): ...` in
    the same ADR;
  - one point replaced: a new ADR for that point, and the old status says
    which point is superseded by which ADR;
  - the direction replaced: a new ADR, the old one `Superseded by ADR-NNNN`
    with nothing else in it edited;
  - an option weighed and turned down that will come up again: its own ADR,
    `Rejected`, kept so the discussion is not repeated.
- Tell the user every choice made for them, so they can overrule it.

## Upgrade-safe

Two promises, and only these can honestly be kept: **our work causes no merge
conflict**, and **whatever a new Fineract version breaks fails a test, never
silently in front of a clerk**.

Reusing Fineract (rungs 2 and 3) means using it from outside. Join to it by the
first way that works:

1. Its REST API, the command pipeline, a business event, a datatable, a code,
   a configuration row.
2. A public service or read-platform interface, called from our code.
3. An aspect in `nepal` around a public service method.
4. Our own SQL **reading** `m_*` tables. This is the usual way here to show
   Fineract's data beside ours: only the columns needed, named in the PR.
5. Replacing a Fineract bean, or editing an Apache or Mifos file: **stop and
   ask the user first**, with what it costs at each upgrade. If agreed: the
   smallest edit, a comment at the spot saying why, an ADR, listed in the PR.

- Ways 3 to 5 each need a test that fails when the thing they lean on moves,
  is renamed or changes shape.
- Fineract's rows are changed only through Fineract (its API, commands or
  services), never by our SQL.
- A rule that changes a Fineract step for everyone (a field now required, a
  step now refused) is weighed first against Fineract's own screens, batch
  API, data import, group and centre flows and its integration tests.
- Our code is shaped so it can be deleted cleanly when upstream catches up.
- Fineract's tables are read, never reshaped: no column, index or constraint
  added to an `m_*` table; ours are `np_*`, pointing at Fineract's rows by id.
- Fineract's own changelogs, tests, build files and library versions stay as
  they are. Ours go in `db/custom-changelog` and our own test classes. A new
  library needs the user's yes.
- Fineract's endpoints keep their behaviour and their answers. New behaviour
  gets an endpoint under `/v1/nepal`; a rule on a Fineract step is an aspect
  that refuses, not a change to what the step returns.
- Frontend the same: our own components and routes, and the smallest possible
  touch on a Mifos file to reach them.
- These rules hold at every level, `lite` included.

## Never cut

- A unit test for every rule; the test behind every join to Fineract.
- Changelog preconditions, rollback for permissions, and a **new** changeset
  instead of editing one that has run.
- Permissions and office hierarchy; what the books show afterwards.
- BS and AD dates; Nepali text; `en-US` and `ne-NE`.
- Members and records created before the feature.
- The live test on a running server, and the browser walk for a changed screen.
- The ADR for every design choice, and the contract in `docs/`.
- Plain words for the user: no law or standard cited, no AI attribution.
- Anything the user asked for.

## Spend fewer tokens

- Grep first, then read only the lines needed. Fineract's large classes are
  never read whole.
- Run Gradle and check scripts so that only failures and the final count come
  back (`-q`, `| tail`, a failures-only switch). Never print a passing list.
- Do not re-run a suite that passed unless code it covers has changed.
- Write a check script once and extend it; do not rewrite it per run.
- Do not paste a file back into the reply; give the path and the lines.
- No planning or analysis files unless asked.
- When an issue is finished and `HANDOFF.md` is updated, tell the user it is a
  good moment for `/clear`.

## The reply

Plain English. End with `Upgrade cost:` (the Apache and Mifos files edited and
the Fineract internals leaned on, or `none`), one or two lines on what was
skipped or not checked, then the numbered next steps for the user.

## Levels

| Level | Behaviour |
|-------|-----------|
| **lite** | Build what was asked. Name the smaller option in one line and let the user pick. |
| **full** | The rules above. Default. |
| **ultra** | Also question the issue: before building, push back on any part the need does not justify. |
