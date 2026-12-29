# Plan: Report context and QuickBooks customer data

**Plan** | [Requirements](requerimientos.md) | [Validation](validacion.md) | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status and scope

Proposed implementation. Cover an applied-context header for the Data Viewer and Reports, multi-value report filters, the duplicate “Tipo de Cliente” presentation, and exact QuickBooks customer `Rep` exposure. `Rep` is a priority deliverable; verification must not wait on the report UI changes.

## Implementation steps

1. [ ] **BE and SharedTypes:** Obtain a representative, redacted QuickBooks Desktop customer source record and compare its native `Rep` to imported schema and stored row. Map the exact value end to end and identify whether already-synced sources need a normal re-sync.
2. [ ] **FE and BE:** Identify where native `CustomerTypeName` and virtual `clientType` are both presented. Remove the duplicate label without dropping or merging business data. Verify existing configurations, imports and report filters.
3. [ ] **SharedTypes, BE and FE:** Inventory report filter kinds, current scalar contracts and consumers. Add multi-value behavior to every applicable discrete filter in every report and verify stored/configured legacy scalar compatibility, parity across execution paths and scope checks.
4. [ ] **FE:** Extend the shared header and summary pattern so currently applied filters, grouping and ranking remain visible while editing controls are hidden. Verify loading, reset, failure and narrow layouts.

## Open implementation evidence

- The currently declared `SalesRepName` is not proof of how the native `Rep` value is stored. Source-to-view evidence is required; do not substitute the representative's name for initials or a code.
- If two distinct type fields contain conflicting real values, preserve both and follow the separate-label rule in the requirements. Any future consolidation or deletion requires a separately approved migration.
- [Public pricing and column layout](../2026-12-28-public-pricing-and-column-layout/requerimientos.md) owns column reordering and general visibility coverage, not customer source mapping.
