# Validation: Report context and QuickBooks customer data

[Plan](plan.md) | [Requirements](requerimientos.md) | **Validation** | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status and executed evidence

Specification only. Static inspection identified the report configuration state, distinct customer type keys with the same label, existing `SalesRepName` field and endpoint audit classifications. No authenticated viewer, report runtime or QuickBooks `Rep` sample has been verified.

On 2026-12-28 in Windows PowerShell, `node --test tests\featureDocs.test.cjs` passed from each of the client, server and SharedTypes workspaces (2 tests each). A local link check also verified all relative links in both new specification sets and exactly one index link per document. These checks validate documentation only.

## Planned acceptance matrix

| Check | FE evidence | BE and SharedTypes evidence | Status |
| --- | --- | --- | --- |
| Applied context | Browser tests for multiple values, grouping order, Top N, hidden controls, draft vs. applied, failed query and reset | Compare summary values with the executed configuration; assert no raw IDs | Not run |
| Multi-value filtering | Report-by-report filter inventory and target tests; keyboard and touch selection, clear, reopen a legacy scalar configuration | Parameterized OR/AND, empty, duplicate, invalid and unauthorized cases; parity of results, totals, export and snapshots; measure against report execution budgets | Not run |
| Customer parameter label | Only one exact “Tipo de Cliente” label; distinct values remain identifiable | Preserve native `CustomerTypeName`, virtual `clientType` and saved filter/configuration mappings | Not run |
| Exact `Rep` | Select `Rep` in Customer view; compare assigned and unassigned rows | Redacted native record to stored schema to authorized API; test a different `SalesRepName`, another company and existing-source re-sync behavior | Not run |
| DATABI visual gate | Compare at `1280×800` and `390×844` to the existing viewer, Reports and “Configuración avanzada”: labeled `h-9` filters, frame-1 controls, atomic reveal, usable narrow summary, no new main-page dividers | Verify existing Logger reporting and sync paths are unchanged except for rendering authorized filter arrays | Not run |
