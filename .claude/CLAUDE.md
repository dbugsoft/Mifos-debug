# Working on the Mifos frontend (team rules)

Every Claude session in this repository reads this file. The full team rules live in the backend repository,
`dbugsoft/fineract-dbug`, file `.claude/CLAUDE.md`: read them once, they apply here too. This file holds what is
specific to the frontend. The skills **`coop-build`** (read `coop-build/frontend.md` before writing code) and
**`coop-review`** are the same as in the backend repository; Mifos's own `AGENTS.md` and `skills/SKILL.md` also apply
(Material components, i18n keys, file headers). Where they disagree with ours, ours win for our own folders.

"The user" in the skills means the developer at the keyboard. Merges to `dev` or `staging`, deploys, and edits to a
Mifos file outside our own folders need **the lead's** yes.

**First thing every session:** read your own `.claude/HANDOFF.md` (personal, never committed; start from
`.claude/HANDOFF.template.md`). **Last thing:** update it. Personal facts (ports, paths, passwords) go in
`CLAUDE.local.md`, listed in your `.git/info/exclude`.

## The product

A Nepali cooperative system on Apache Fineract and this Mifos web app, used by real cooperative staff. Every change is
judged by: does it work for a clerk at the counter, does it keep the books right, does it survive the next Mifos
upgrade. "It compiles" is not a result.

- Branch `dev` is ours. Work in a worktree cut from `origin/dev`, never in your main checkout.
- Issues are filed in `dbugsoft/fineract-dbug` as `[FE]` (this repository has issues switched off) and tracked on the
  **MIFOS** project board (21) only, one assignee each.
- **Link the issue with `Part of dbugsoft/fineract-dbug#N`** in the PR body, never `Closes #N`: a bare `#N` points at
  this repository, and a full `Closes dbugsoft/fineract-dbug#N` would close the issue on merge, before QA has checked
  the screen. The lead closes it once QA passes.
- CI checks may not run; the checks below are the build.

## Upgrade safety

Every edit to a Mifos file is a future merge conflict with `openMF/web-app`.

- New work goes in a folder of ours: `src/app/coop`, `src/app/compliance`, `src/app/coop-dashboard`,
  `src/app/lending`, `src/app/governance-register`, `src/app/management-reports`, `src/app/clients/membership`,
  `src/app/clients/member-address`, `src/app/shared/nepali-date-input`, `src/app/shared/dual-date`,
  `src/app/core/bs-calendar`, and (ADR-0076) `src/app/coop-datatables`.
- A Mifos file is touched only to hang ours in (a route, a tab, a menu entry), with the smallest edit and a comment at
  the spot. List every such file in the PR.
- Before a custom fix, check `openMF/web-app` `dev` for an existing fix and take it unchanged.
- Lists of choices come from a backend endpoint, never a list kept in the frontend. Their translated words live in the
  language files keyed by the code, with the English label as fallback.

## Building

1. Read the issue and its links fully; check what Mifos, Fineract and our folders already have.
2. Design for the clerk: which screen and step, what they see before and after, what happens to old data. Follow the
   existing Mifos look; do not redesign a screen unasked; for layout changes describe or sketch first.
3. Texts in `en-US` and `ne-NE` (English in the other locales). Plain words, no law or standard citations.
4. Dates: BS and AD with our `nepali-date-input` and `dual-date`. Amounts: lakh/crore.
5. Member pages are `/#/members/{id}/...`.

## Done means verified

1. `npx ng build --configuration development`; eslint, stylelint and prettier on changed files; jest for the area,
   compared with a clean `origin/dev` baseline (some `src/app/clients` tests already fail on `dev`).
2. Run against your local backend: `npx ng serve --port 4200` with `src/assets/env.js` `fineractApiUrl(s)` pointed at
   it (never commit that edit).
3. **Open every changed screen at 1440 and 390 wide**, walk the flow, look at the screenshots, fix what is wrong.
4. Run **`coop-review`** on your branch and fix its "must fix" findings before asking for review.
5. PR body: `Part of dbugsoft/fineract-dbug#N`, what and why, how it was tested (screenshots), edge cases, **every
   Mifos file edited**, what is not done, and staff setup (or "none"). No Claude/AI attribution anywhere. Never
   `--no-verify`.
6. Report honestly what was verified and what was not.
