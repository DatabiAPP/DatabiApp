# Requerimientos: Filtro por fecha de importación

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | **Requerimientos** | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Backend (BE) — Requirements: Data import date filter

### Scope, decisions, and context

Users can select a calendar day in the Data Viewer and find rows first inserted into DATABI on that day, whether a QuickBooks Desktop connection was newly created or refreshed. Import date is not a QuickBooks business date, `TimeCreated`, `TimeModified`, last edit, connection creation, or synchronization run time. The filter only covers stored rows; it does not reconstruct deleted rows or track every re-fetch.

#### Persistent row metadata

- Store `importedAt` as a reserved Server-managed UTC instant in the existing tenant collection. Capture the Server time of the insert batch and persist it in the same write as the row. The existing source and canonical table determine row identity. Updates, retries of committed rows, and user edits do not move a row to a different day.
- Use the same rules for all QuickBooks insert paths: initial creation, manual refresh, scheduled sync, retries, and writes routed to `Items`. Preserve lookup, checkpoint, and insert-only or update semantics. Do not assign dates to rows that did not commit; successful batches from a partial run keep their dates.
- Protect the key from provider payloads, user edits, and bulk set/unset operations. Keep it separate from provider and virtual-parameter schemas. Legacy rows without a verified timestamp remain visible without the filter and display **Unknown**. Do not date them from a subsequent update, a QuickBooks timestamp, source creation, a MongoDB ID, or a run summary.

#### Data Viewer and query contract

- Offer a single-day picker with a clear action, no future dates, and a `DD/MM/YYYY` display in the Spanish UI regardless of browser locale. Explain first import versus QuickBooks dates and show the Viewer IANA time zone in the filter help. Grid and detail dates use that same zone.
- Send a typed `{ date: 'YYYY-MM-DD', timeZone: string }` filter. Return nullable `importedAt` for reads. The Server rejects invalid dates or unsupported zones and queries from local midnight inclusive to the next local midnight exclusive, resolving both in the requested zone to account for daylight-saving changes.
- Restrict the query to a source and table owned by the verified company and require existing Viewer read permissions. Filter before counting and paginating using the same scope and predicates. A valid day with no matches is an empty result, not an error.
- The date filter composes with search and [required-parameter filters](../2026-11-29-Parametros-obligatorios-por-empresa/requerimientos.md). Changing it resets pagination; clearing it leaves other filters in place. Report dates, report behavior, and existing exports do not change.

Other providers, date-range queries, and a per-row re-import audit log are outside scope. See [synchronization observability](../2026-11-28-Observabilidad-de-sincronizacion/requerimientos.md) for run history.
