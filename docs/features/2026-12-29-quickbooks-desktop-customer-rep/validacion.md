# Validation: QuickBooks Desktop customer Rep

[Plan](plan.md) | [Requirements](requerimientos.md) | **Validation** | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status and executed evidence

Specification only. Static inspection confirmed the existing `SalesRepName` catalog entry and the Customer viewer and sync permissions recorded in the endpoint manifest. No native QuickBooks sample, runtime ingestion, authenticated viewer, or re-sync has been verified.

## Planned acceptance matrix

| Check | Evidence required | Status |
| --- | --- | --- |
| Exact source value | Compare the QuickBooks Desktop display, redacted connector record, stored row, authorized API schema and response, and viewer cell for the same customer. Include a case with a differing representative name; assert the name was not used as a substitute. | Not run |
| Blank and compatibility | Verify a genuinely unassigned customer and a legacy row without `Rep` remain visible with blank cells. Confirm existing representative data and saved viewer layout remain intact. | Not run |
| Existing sources | Re-sync an isolated pre-existing source and compare against a fresh import, or document the verified connector/schema limitation and supported refresh path. | Not run |
| Authorization and audit | Deny another company's source read. Verify existing manual sync permission checks and lifecycle audit without a new customer-edit entry. | Not run |
| Viewer presentation | Use the existing Customer viewer and column picker at `1280×800` and `390×844`. Verify selection, read-only display, frame-1 viewer controls and absence of new page overflow or layout changes beyond the column. | Not run |
