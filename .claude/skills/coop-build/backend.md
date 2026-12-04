# Backend: how this code is kept

Read before writing backend code. Surveyed from `org.apache.fineract.nepal` on
2026-10-13; when the code beside you does it differently, the code wins: say so
and correct this file.

## Shape of a feature

One package per feature under `nepal` (ADR-0055, kept by `PackageLayoutTest`):

- `nepal/<feature>` or `nepal/<area>/<feature>`, never deeper. Areas today: `aml`, `coopregistry` (the separate
  registration product: `auth`, `registration`, `tenant`), `infrastructure` (used by many features, not a feature:
  `content`, `mail`, `setting`, `upload`, `image`, `database`, `openapi`), `lending`, `member`. Single features:
  `calendar`, `dashboard`, `governance`, `location`, `servicecenter`, `useraccess`.
- Every class of the feature side by side; the role is in the class name, never in a folder. No folder called `api`,
  `data`, `domain`, `service`, `repository`, `handler`, `exception`, `config`, `util`, `web`, `security` (the one
  exception is `aml/api`, all AML endpoints, which share request helpers).
- A folder holds classes or feature folders, not both. A big feature splits by sub-feature, never by layer.
- A test sits in the package of the class it tests.

- `XxxRules`: the rules as pure functions, no Spring, no database, with a
  `XxxRulesTest`.
- `XxxService`: SQL through `JdbcTemplate`. No JPA entities; this code has none.
- `XxxApiResource`, `XxxData` for answers, a named exception for not found.
- Tables `np_*` in the next `db/custom-changelog/NNN-*.xml`.
- A contract for the screens in `docs/<feature>.md`, posted on the frontend
  issue (an existing one first; otherwise a new one for Binita or Simran).
- A list of options is served by the backend (code and English label) and
  writes are checked against it. Nepali words go in the frontend language
  files, keyed by the code.

## Which database, which connection, which changelog

Three databases. Decide which one the data belongs to before writing a table or
a query, and say it in the ADR. Never mix them.

| The data belongs to | Connection | Changelog | Tables |
|---|---|---|---|
| One cooperative (a tenant). Almost everything. | `@Qualifier("jdbcTemplate")`, routed to the tenant of the request | `db/custom-changelog/NNN-*.xml`, runs on every tenant at start | `np_*` |
| The registry: before or outside a tenant (registration, its users, its documents) | `@Qualifier("coopRegistryJdbcTemplate")` | `db/outside-fineract-changelog/nepal-coop-registry.xml` | `coop_*` |
| The list of tenants | `@Qualifier("tenantStoreJdbcTemplate")`, only for provisioning | none of ours | Fineract's |

- Always name the qualifier. The tenant datasource is forced to be the primary
  one, so an unqualified `JdbcTemplate` or `DataSource` silently gets it.
- Registry code has no tenant request. To work on one tenant's database it
  goes through `TenantDatabaseAccess` (short-lived connection, one
  transaction), never the routed `jdbcTemplate`.
- Tenant code never reads the registry to answer a tenant request, nor the
  other way round. Data both need (the location list) is a copy in each,
  seeded from one file in `db/custom-changelog-data`.
- Transactions: `@Transactional` on the service method. `TransactionTemplate`
  only where one piece must commit by itself whatever happens to the rest (as
  the AML checks do), with a comment saying why.
- Tenant changelog: one file per feature, next number; author `debugsoft`;
  changeset ids `NNN-np-<what>`; `preConditions onFail="MARK_RAN"` on every
  changeset; rollback for seeds and permissions; PostgreSQL SQL is fine. It
  runs on every tenant, old and new, with and without data: write it for both.
  Nothing of ours goes in `db/changelog/tenant/parts` (three older files sit
  there; do not add to them).
- Registry changelog: portable column types (`BIGINT autoIncrement`).

## API

- Jakarta `@Path` resources (no `@RestController`), each with Swagger `@Tag`
  and `@Operation` on every method.
- Path `/v1/nepal/<feature>`. The registry is `/nepal/coop-registration/...`.
  A few older paths have another form (`/v1/nepal-locations`,
  `/v1/nepal-dashboard`): leave them, do not copy the form.

## Permissions

- Seeded in the feature's own changelog: `<insert tableName="m_permission">`,
  code `ACTION_ENTITY`, `can_maker_checker` false (nothing of ours uses
  maker-checker), an `sqlCheck` precondition, and a rollback that deletes
  from `m_role_permission` first.
- Given to no role unless the user names one. Say so in the PR.
- Every new or changed permission, every step that needs a second person and
  every person or login a feature depends on goes into
  `docs/staff-and-roles.md` in the same PR.
- Checked in code with `context.authenticatedUser().validateHasReadPermission`
  or the feature's own small helpers (`requireRead`, `requireUpdate`,
  `requirePermission`), and office reach with a `requireVisible`-style check.
- Data only some may see (declarations, compliance) uses a permission that
  counts only when held by name, as `GovernanceAccess` and the compliance
  access classes do.

## Changing Fineract's data

- A Fineract step (create or activate a client, a share or savings account, a
  password change) goes through `PortfolioCommandSourceWritePlatformService`
  with `CommandWrapperBuilder`, so it is checked and logged as Fineract's own.
- Our own writes (ADR-0051): no write without a record of who did it and
  when. Say in the feature's ADR, in one line, which record it is.
  - Through the pipeline (`@CommandType(entity, action)`, an own `XxxCommands`
    class, a thin handler that only calls our service): a record of ours
    edited in place with no history of its own (an address, a service centre,
    a setting), and an administrative act on a login or role.
  - Directly to our service: the feature keeps its own history (rows never
    rewritten, who and when on each, a mistake marked not deleted); or the
    data is need-to-know (the pipeline copies the request body into the
    general audit table); or the request is a file upload.
  - Neither a command nor a history is a defect.
- Our SQL writing an `m_*` table exists in three old places (`m_appuser` for
  the tenant administrator and the login lock, one `m_code_value` insert). Do
  not add another. Whoever changes `m_appuser` must clear Fineract's user
  caches through `FineractUserCaches`.

## Errors

- A refused step: `GeneralPlatformDomainRuleException("error.msg.<feature>.
  <what>", "<plain English sentence>")`.
- A wrong field: `PlatformApiDataValidationException` with `ApiParameterError`
  naming the parameter.
- Not found: an exception of ours extending
  `AbstractPlatformResourceNotFoundException`, code
  `error.msg.<feature>.<what>.not.found`.
- The message is what a clerk reads: plain, no citation, in English.

## Caches, jobs, files, settings

- Cache only lists that do not change (`@Cacheable`, as the locations do).
  When our code changes something Fineract caches, evict the same caches.
- A scheduled job uses Fineract's job framework: an `XxxJobConfig` with a
  `JobNameProvider` bean and a tasklet. No `@Scheduled`.
- Uploads go through the existing content store (`CoopContentService`, root
  `NEPAL_COOP_CONTENT_ROOT`), within `UploadLimits`, with the type checked by
  content, not by name. A removed file is marked, not deleted.
- What a cooperative changes for itself is a row in `np_setting`. What a
  deployment sets is `${ENV:default}` in `application.properties`, an
  `XxxProperties` class, and a line in `deploy/required-settings.txt`.

## Tests

- `XxxRulesTest`: plain JUnit 5, no Spring context (none of the 65 test
  classes starts one). Mockito only where a service needs a collaborator.
- Every aspect has a test with two checks, and a new aspect gets both (see
  `ShareRulesTest`): the guard hooks every method it should
  (`theGuardHooksEveryOneOfThem`), and each hooked Fineract class and method
  still exists with the same parameters (`Class.forName(...)`,
  `getMethod(...)`, failing with "... is gone"). A pointcut that matches
  nothing fails silently, so this test is the only alarm.
- A live script `docs/testing/<feature>-checks.cjs`, run twice in a row,
  printing only failures and the count; then the earlier scripts for the
  areas the change touches.
