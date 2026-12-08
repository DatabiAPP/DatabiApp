# Plan: Report types in the interface

[Requirements](requerimientos.md) · [Validation](validacion.md) · [Constitution](../../constitución.md)

## Implementation and rollout

1. Rename and enable the sections in the [report sections schema](../../src/config/reportsSchema.ts) and the [locale](../../src/i18n/es.ts). Add Items and Purchases pages that reuse the [report viewer](../../src/components/reports/ReportViewer.tsx) filtered by catalog section.
2. In the report viewer, derive available controls from the catalog's allowed controls rather than report keys such as `customer-list`.
3. Reuse the existing [view-preference service](../../src/api/viewPreferenceService.ts) with `viewType: 'report'` for visible-column preferences.
4. Add the Sales customer criterion and the Pareto Top N option to the report request and template state.
5. Release after the matching SharedTypes contract and Server catalog are available.
6. [x] Keep this package limited to translating the server-published type into sections and controls; do not duplicate formulas or independent catalog rules.
