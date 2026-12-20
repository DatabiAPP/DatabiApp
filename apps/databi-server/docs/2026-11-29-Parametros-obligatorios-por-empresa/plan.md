# Plan: Company-required parameters

[Requirements](requerimientos.md) · [Validation](validacion.md) · [Constitution](../../constitución.md)

## Implementation

1. Define typed rule reads and writes, incomplete filters, source/table totals, and row-level missing keys in SharedTypes. Reuse its QuickBooks catalog and canonical names.
2. Persist rules in the [company rule model](../../models/companyRequiredParameterModel.ts) and verify access on every operation in the [rule service](../../services/companyRequiredParameterService.ts). Provision the dedicated owner capability through the existing [bootstrap command](../../scripts/bootstrap-authorization-admin.ts).
3. Use the [completeness utilities](../../utils/requiredParameterUtils.ts) in the [table data service](../../services/tableDataService.ts) to annotate rows, count warnings, and filter before pagination. Preserve the existing virtual-parameter resolution and edit workflows.
4. [ ] Group the existing management section inside Advanced Settings while retaining its independent `company_required_parameters:manage` authorization, per-table state, and save path; do not gate it on `company_settings:update`. Keep user-facing text in the Client locale and Server text catalog (`getServerTexts()`).
5. In a rollback, disable the controls and warnings without deleting rule sets or changing imported rows.
