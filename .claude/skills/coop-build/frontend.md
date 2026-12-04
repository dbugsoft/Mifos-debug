# Frontend: how this code is kept

Read before writing frontend code. Surveyed from `dbugsoft/Mifos-debug`
`origin/dev` on 2026-10-13; when the code beside you does it differently, the
code wins: say so and correct this file.

## Where

- Work in a worktree cut from `origin/dev`, never in your main Mifos
  checkout: keep that one on `dev` to read from.
- Our own areas: `src/app/coop` (the registry), `src/app/compliance`,
  `src/app/coop-dashboard`, `src/app/clients/membership`,
  `src/app/clients/member-address`, `src/app/shared/nepali-date-input`,
  `src/app/core/bs-calendar`.
- A new feature is a new folder of ours. A Mifos file is touched only to hang
  ours in: a route, a tab, a menu entry. List every such file in the PR.
- Member pages are `/#/members/:clientId/...`, not `/clients`.

## Components

- Standalone components, `inject()` instead of constructor parameters,
  signals for state, `@if` / `@for` in templates. Selector prefix `mifosx-`.
- Subscriptions end with `takeUntilDestroyed`.
- Reactive forms with `mat-form-field` and `mat-error`. Dialogs with
  `MatDialog`, tables with `mat-table`.
- Dates: `mifosx-nepali-date-input`. No `mat-datepicker` in our screens.

## Talking to the backend

- Only a `<feature>.service.ts` calls `HttpClient`; a component never does.
- Tenant features use paths like `/nepal/<feature>`; the prefix is added by
  the existing interceptor. The registry (`src/app/coop`) has its own base
  (`environment.coopApiUrl`), its own sign-in, guard and `queries/`: do not
  mix the two.
- Errors are shown by the existing error interceptor from the server's
  message. Do not add a second message for the same failure.
- Hide what a user may not do with `mifosxHasPermission`; the server still
  checks.
- Lists of options come from the backend. Never keep a copy in the frontend.

## Words and look

- Every text through `| translate`, keys `<area>.<screen>.<name>` (as
  `compliance.screening....`). Real text in `en-US` and `ne-NE`; the English
  copied into the other eleven language files.
- A code from the backend is translated by its code, with the English label
  as the fallback.
- Keep the Mifos look: its components, spacing and the theme's CSS variables.
  No new hard-coded colours.
- A new field or action: say which screen and step a clerk finds it in and
  what the preview shows, before building. A layout change is described or
  mocked first.

## Checks

- A jest spec with `TestBed` beside the component. Compare failures with a
  clean `origin/dev` (42 already failing in `src/app/clients`, 2026-10-06).
- `npx ng build --configuration development`; eslint, stylelint and prettier
  on the changed files.
- Open every changed screen at 1440 and 390 wide and read the screenshots.
- `src/assets/env.js` pointing at the local backend is never committed.
