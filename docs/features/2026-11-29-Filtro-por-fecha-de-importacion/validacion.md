# Validación: Filtro por fecha de importación

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | [Requerimientos](requerimientos.md) | **Validación** | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Backend (BE) — Validation: Data import date filter

### Evidence and acceptance criteria

- **Initial and subsequent imports:** an old QuickBooks record belongs to the day DATABI first inserts it. Refreshing a connection can insert a row on the new day while an updated row stays on its original day. Re-fetching, editing, or retrying committed rows does not move them. See the [metadata tests](../../../apps/databi-server/tests/importDateMetadata.test.ts) and [bulk insert tests](../../../apps/databi-server/tests/bulkInsertOnlyOperations.test.ts).
- **Partial failure:** committed batches keep their timestamps. If a failed batch first commits during a later retry, its rows belong to that later day. Verify both regular and routed `Items` writes.
- **Day boundaries:** a timestamp at local midnight belongs only to the new day. Daylight-saving transitions use distinct local midnights rather than fixed 24-hour windows. Verify that grid and detail display agree with the filter. See the [date utility tests](../../../apps/databi-server/tests/dateUtils.test.ts).
- **Legacy and combined filters:** a legacy row stays unknown after an update-only refresh. Date, search, and completeness filters intersect with accurate totals across pages; clearing the date leaves other filters active. Invalid dates or zones return a validation error. An unauthorized source returns neither rows nor totals. See the [Viewer query tests](../../../apps/databi-server/tests/tableDataRequiredParameters.test.ts).
- **Synthetic seed already applied:** 340,945 rows received 2026-11-27 and 340,946 received 2026-11-28, for a total of 681,891 rows. A subsequent dry run reported no remaining eligible rows. This records the seed operation, not evidence of actual historical import dates. Do not rerun it as part of documentation validation.
