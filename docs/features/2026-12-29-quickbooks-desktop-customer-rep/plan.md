# Plan: QuickBooks Desktop customer Rep

**Plan** | [Requirements](requerimientos.md) | [Validation](validacion.md) | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status and scope

Proposed priority feature: bring the exact native `Rep` value from QuickBooks Desktop into the `Customer` table. It can be implemented and verified independently of [report context, multi-value filters, and customer type labels](../2026-12-28-report-context-and-customer-data/plan.md).

## Implementation steps

1. [ ] **BE:** Obtain a redacted sample pairing the QuickBooks Desktop `Rep` display with the same customer's connector record. Include an unassigned customer and, where available, one whose `SalesRepName` differs. Confirm the native field path before mapping.
2. [ ] **BE and SharedTypes:** Carry the verified value through existing Customer ingestion, persisted rows and schema metadata. Confirm whether existing sources can populate the field with normal re-sync or need a supported connector/schema refresh; verify that both existing and fresh sources remain readable.
3. [ ] **FE:** Expose `Rep` through the existing Customer viewer and column selector, without making it editable or altering saved column preferences.
4. [ ] **All layers:** Verify source-to-view equality, blank handling, source isolation and the applicable re-sync path using the [acceptance matrix](validacion.md#planned-acceptance-matrix).

## Open evidence

- The actual native connector path and the supported population path for existing sources are not yet verified. If the connector does not emit the exact value, identify the required source change before claiming the feature works; do not substitute the representative's name.
