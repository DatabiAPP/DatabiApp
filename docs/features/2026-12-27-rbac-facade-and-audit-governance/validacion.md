# Validation: RBAC, Facade, and Audit Governance

> Record evidence for the canonical monorepo specification. Separate completed checks from planned checks.

[Plan](plan.md) | [Requirements](requerimientos.md) | **Validation** | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status

- **Implemented & automated-verified across SharedTypes, BE, and FE (2026-12-27).** Runtime remediation for `TODO-1`–`TODO-7` is covered by automated unit and integration suites; live authenticated browser end-to-end verification and production build profiling remain pending.

## Executed evidence (2026-12-27)

| Check | Command/environment | Result | Limitations |
| --- | --- | --- | --- |
| Read-only 128-endpoint `roles-facade` & UI gate audit | Static inspection across 13 routers, 14 controllers, `companyAuthorizationFacade.ts`, `authorizationService.ts`, domain services, and client permission hooks | Completed prior to implementation (`VULN-01`–`VULN-12` cataloged). | Superseded by automated verification rows below. |
| SharedTypes build & tests | `pnpm --filter './packages/sharedtypes' exec tsup --clean`; `npm --prefix packages/sharedtypes test` | **PASS — 60/60** (`dist/index.mjs` `126.40 KB`). | Unit/contract tests without live database. |
| Server typecheck & lint | `apps/databi-server/node_modules/.bin/tsc --noEmit`; `../../node_modules/.bin/eslint . --quiet` | **PASS — 0 errors** (`tsc` exit `0`, `eslint` exit `0`). | Static compilation & lint only. |
| Server RBAC, governance, sync recovery & logger suites | `node --import tsx --test --test-concurrency=1 tests/endpointGovernance.test.ts tests/authorization.test.ts tests/syncRunRecovery.test.ts tests/loggersFeature.test.ts` (inside `apps/databi-server`) | **PASS — 87/87** (includes `ENDPOINT_GOVERNANCE_MANIFEST` 100% route/catalog parity, `VULN-01..09` + `A1`/`A4`/`A6` hardening, `Organization.authzRevision` monotonicity, and `loggersFeature` committed-log tests). | Uses `mongodb-memory-server` replica set rather than live Atlas cluster. |
| Additional Server route/service suites | `node --import tsx --test --test-concurrency=1 tests/reportRegistry.test.ts tests/session.test.ts tests/authFlow.test.ts tests/userViewPreference.test.ts tests/companyAdvancedSettings.test.ts tests/dataSourceActivity.test.ts tests/companyRequiredParameterService.test.ts tests/tableDataRequiredParameters.test.ts tests/exportFormat.test.ts` (inside `apps/databi-server`) | **PASS — 95/95**. | Full `test:items` (`itemsImport.test.ts`) was not part of this run. |
| Client RBAC & activity log suites | `node --test --test-concurrency=1 tests/authLocale.test.cjs tests/baseCurrencyViewer.test.cjs tests/companyCurrencyPresentation.test.cjs tests/logsPage.test.cjs tests/companyActivityLabels.test.cjs tests/activityGrantLocalization.test.cjs tests/rbacGovernanceGates.test.cjs tests/dataTable.test.cjs` | **PASS — 110/110** (includes `rbacGovernanceGates` tests for `A2`, `A3`/`VULN-06`, `A4`, `VULN-10` export-file/paginated run, and `ConfigurationCenter` gates, plus `logsPage`/`companyActivityLabels`/`activityGrantLocalization`). | Mocked HTTP adapters in JSDOM. |
| Client TypeScript & ESLint | `.\node_modules\.bin\tsc --noEmit --incremental false`; `..\..\node_modules\.bin\eslint src --format stylish` (inside `apps/databi-client`) | **PASS — 0 errors** (`7` pre-existing warnings). | `eslint` scoped to `src` to exclude vendor `public/pdf.worker.min.mjs`. |

## Acceptance matrix

| Requirement | FE evidence | BE evidence | SharedTypes evidence | Status |
| --- | --- | --- | --- | --- |
| `VULN-01` (`A2`): `allowedDelegablePermissions` enforcement on `updatePolicy` / `restorePolicyRevision` & pure RBAC `company_settings` | `rbacGovernanceGates.test.cjs` (`A2` MatrixPage non-admin `company_settings`) & `createCompanyUser.test.cjs` Chunk 1 | `authorization.test.ts` (`VULN-01` hardening test PASS in `87/87` run) | `AuthorizationGrant` & catalog contracts (`60/60` PASS) | **Implemented & automated-verified** |
| `VULN-02` & `VULN-03`: Sibling-`empresa` reachability on invitations & managed-user deletion | `createCompanyUser.test.cjs` Chunks 1 & 4 | `authorization.test.ts` (`VULN-02`/`03` hardening PASS) | Existing shared contracts | **Implemented & automated-verified** |
| `VULN-04`: `CRON_SECRET` protection on `POST /geo/sync` and `POST /geo/codigos-postales/sync` | N/A | `endpointGovernanceManifest.ts` (`cron` authz) & `endpointGovernance.test.ts` PASS | N/A | **Implemented & automated-verified** |
| `VULN-05`–`VULN-12` (`A1`, `A3`, `A4`, `A6`): `data_viewer:download`, `SyncRun` `:id`, `report:export`, org-scoped capabilities & UI gates | `rbacGovernanceGates.test.cjs` (`A3`/`VULN-06`, `A4`, `VULN-10`, `ConfigurationCenter`), `reportAdvancedFiltersModal.test.cjs` (**43/43**) & `createCompanyUser.test.cjs` (split chunks `50/50`) | `authorization.test.ts`, `syncRunRecovery.test.ts` (`VULN-08`), `tableDataRequiredParameters.test.ts`, `reportRegistry.test.ts`, `exportFormat.test.ts` PASS | `AUTHORIZATION_RESOURCES` / `LOG_ACTION_CODES` (`60/60` PASS) | **Implemented & automated-verified** |
| Fail-closed `ENDPOINT_GOVERNANCE_MANIFEST`, `AuthorizedCompanyScope` tokens & coupled audit logging | `logsPage.test.cjs` & `activityGrantLocalization.test.cjs` PASS | `endpointGovernance.test.ts` & `loggersFeature.test.ts` PASS (`87/87` batch) | `LOG_ACTION_CODES` / `ALLOWED_FIELDS` / `AUTHORIZATION_CATALOG` parity (`60/60` PASS) | **Implemented & automated-verified** |
| Monotonic Authorization Revision Observer (`Organization.authzRevision` + `X-Databi-Authz-Rev` + `authzSlice` + `BroadcastChannel`) | `tableViewerCache.test.ts` (`authzObserver` & `scopedCache` invalidation test PASS in `73/73` TS run) | `authorization.test.ts` (`Organization authzRevision monotonicity` PASS in `87/87` batch) | `authzRevision?: string` build & tests (`60/60` PASS) | **Implemented & automated-verified** |

## Cross-layer validation and remaining gaps

- [x] Negative regression tests in `apps/databi-server/tests/authorization.test.ts` and `apps/databi-server/tests/endpointGovernance.test.ts` pass alongside `rbacGovernanceGates.test.cjs` and `loggersFeature.test.ts`.
- [x] `apps/databi-server/tests/endpointGovernance.test.ts` verifies 100% Express route catalog coverage and `AUTHORIZATION_CATALOG` / `LOG_ACTION_CODES` parity.
- [ ] Run an authenticated browser check (`1280×800` & `390×844`) exercising invitation revocation (`A4`), `company_settings` delegation (`A2`), and cross-tab `X-Databi-Authz-Rev` invalidation against the running server.
