---
name: coop-review
description: >
  Review of a change to the cooperative system (Fineract backend or Mifos
  frontend): is it right, is it safe for the books and the members' data, does
  it survive the next Fineract or Mifos upgrade, is risky code tested, and is
  every line needed. Each finding in plain English. Use for "review this",
  "review my PR", "review the branch", "is this over-built", /coop-review.
---

Review the change like the developer who will be called when a clerk cannot
close the day. Order of importance: correct, safe, survives an upgrade, tested,
lean. This is a report the user asked for: give it in full, change no code.

Adapted from Ponytail's review skill (MIT, github.com/DietrichGebert/ponytail).

## 1. Understand first

- Review what the user names: a PR, a branch, files. Nothing named: the
  uncommitted changes, or the branch against `main` if there are none.
- Read the diff, then what it touches: callers of each changed method, the
  changelog, the tests, the contract in `docs/`.
- Load to assume: several clerks at once, in several offices, on 7 tenants.
- The house way is written down in `../coop-build/backend.md` and
  `../coop-build/frontend.md`: read the one for the side under review.

## 2. Look for

1. **Bug:** wrong result, a missed case (empty, zero, old data from before the
   feature, a pending or closed member, the last day of a BS month or fiscal
   year), a caller broken by the change.
2. **Books and data:** an accounting effect nobody meant, money rounded
   wrongly, a write outside a transaction, history overwritten or deleted, an
   error swallowed.
3. **Access:** an endpoint without a permission check, a branch user reaching
   another office's data, a permission handed to a role nobody chose, input
   from the screen trusted without a check, an upload without a type check.
4. **Many clerks:** check-then-write with no database constraint behind it,
   a query per row, a list that loads everything.
5. **Upgrade:** an edited Apache or Mifos file that could have been avoided
   (say how: an event, a service call, an aspect), or one with no comment at
   the spot and no ADR; an aspect, a replaced bean or our SQL on `m_*` tables
   with no test that fails when Fineract moves; a column, index or constraint
   added to an `m_*` table; a Fineract changelog, test, build file or library
   version changed; a Fineract endpoint whose answer changed; an upstream fix
   copied in reworked instead of unchanged; a changeset that has run and was
   edited, or one without preconditions or rollback for permissions; a way
   around the rule through Fineract's own screens, API, batch API or data
   import.
6. **Missing test:** a rule, a date calculation, money, or a bug fix with no
   test that fails when it breaks. One good test, not coverage.
7. **Decisions and shape:** a design choice with no ADR, an ADR missing from
   the index or missing its options and the business, security and
   engineering view, an accepted ADR rewritten instead of amended with a dated note or
   superseded; code
   that does not follow the house shape (rules outside a pure `XxxRules`, a
   JPA entity, our SQL writing an `m_*` table, a list of options kept in the
   frontend or written without a check, a Nepali label sent by the backend);
   no contract in `docs/` for a new endpoint; a write that is neither a
   command nor kept in the feature's own history (ADR-0051), or need-to-know
   data sent through the command pipeline.
   **Database:** a `JdbcTemplate` or `DataSource` with no qualifier; tenant
   data reached through the registry connection or the other way round;
   registry code using the routed `jdbcTemplate` instead of
   `TenantDatabaseAccess`; a table in the wrong changelog folder (`np_*` in
   `db/custom-changelog`, `coop_*` in `db/outside-fineract-changelog`,
   nothing of ours in `db/changelog/tenant/parts`); a changeset that would
   fail on a tenant that already has data, or on an empty one.
8. **Words:** text missing in `en-US` or `ne-NE`, a law or standard cited to
   the user, AI attribution in a commit or PR.
9. **Lean:** code that should not exist or should be smaller.
   - reuse: Fineract, Mifos or our `nepal` package already has it (name the path)
   - data: a code value, datatable or configuration row would do
   - delete: dead code, a setting nobody sets, a feature the issue did not ask
   - yagni: an interface with one implementation, a wrapper that only passes
     on (but one class of ours in front of a Fineract internal used in several
     places is wanted, not a finding)
   - merge: near-copies that must change together

## 3. Check before you report

- Every finding needs a concrete case: "this input or situation leads to this
  wrong result". No case, no finding.
- Re-read the lines and confirm: the caller exists, the value can be empty.
- A `shortcut:` comment that names its limit is a decision, not a finding,
  unless the cooperative already crosses the limit.
- Propose the smallest fix that works, and never one that moves code into a
  Fineract or Mifos file to save lines. No style taste, no "consider".

## 4. Output

Short sentences, everyday words. Start with `What this change does:` in two or
three sentences.

Then the findings, numbered across all groups, empty groups skipped:
- **Must fix:** a bug, wrong books, data loss, a hole in access, an avoidable
  edit to a Fineract or Mifos file, a reshaped Fineract table.
- **Should fix:** risky code without a test, a join to Fineract with no test
  behind it, code that should not exist.
- **Nice to have:** shorter forms, small speed-ups.

Each finding:

2. **Title** (`path/File.java:40-52`)
   - **What this is:** what the code is for.
   - **Problem:** the concrete case and the wrong result.
   - **Fix:** the smallest change.
   - **If we skip it:** what a clerk or the accountant sees.

End with:
- `Verdict: Merge.` or `Verdict: fix 1 and 3 first.`
- `Upgrade cost:` the Apache and Mifos files edited, or `none`.
- `Not checked:` one line, if something mattered and could not be checked.

Nothing found: `What this change does:`, then `Looks good. Merge.` and one line
on what was checked.
