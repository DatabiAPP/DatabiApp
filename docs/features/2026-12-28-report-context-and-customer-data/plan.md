# Plan: Report context, multi-value filters, and customer type labels

**Plan** | [Requirements](requerimientos.md) | [Validation](validacion.md) | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status and scope

Implementation is in the working tree; acceptance remains open where [validation evidence](validacion.md) is incomplete. This feature covers an applied-context header for the Data Viewer and Reports, multi-value report filters, and the duplicate “Tipo de Cliente” presentation. [QuickBooks Desktop customer Rep](../2026-12-29-quickbooks-desktop-customer-rep/plan.md) is a separate feature and is not a dependency of this work.

## Implementation steps

1. [ ] **FE and BE:** Identify where native `CustomerTypeName` and virtual `clientType` are both presented. Remove the duplicate label without dropping or merging business data. Verify existing configurations, imports and report filters.
2. [ ] **SharedTypes, BE and FE:** Inventory report filter kinds, current scalar contracts and consumers. Add multi-value behavior to every applicable discrete filter in every report and verify stored/configured legacy scalar compatibility, parity across execution paths and scope checks.
3. [ ] **FE:** Extend the shared header and summary pattern so currently applied filters, grouping and ranking remain visible while editing controls are hidden. Verify loading, reset, failure and narrow layouts.

## Open implementation evidence

- If two distinct type fields contain conflicting real values, preserve both and follow the separate-label rule in the requirements. Any future consolidation or deletion requires a separately approved migration.
- [Public pricing and column layout](../2026-12-28-public-pricing-and-column-layout/requerimientos.md) owns column reordering and general visibility coverage, not customer source mapping.
