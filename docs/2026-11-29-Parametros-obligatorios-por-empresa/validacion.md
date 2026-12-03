# Validation: Company-required parameters

[Plan](plan.md) · [Requirements](requerimientos.md) · [Constitution](../../constitución.md)

## Evidence and acceptance criteria

- **Catalog and configuration:** `Customer` offers 21 parameters and `Items` nine in separate sections. Tables with no eligible defaults are hidden. Bulk selection affects only its own section; saving an empty selection removes its rules.
- **Active company:** in Company Management, switch from company A to B in the dashboard header as a platform owner. Verify that only B's settings can be edited, including when a save from A finishes later. With no active company, no rules are requested or shown.
- **Authorization:** an Admin of company A cannot manage company B without an Admin assignment there. Empresario, Empleado, and Analista cannot use the management API. The owner can manage the target company's rules without receiving its row access. Read-only users can see missing values but cannot edit rows or rules. See the [rule service tests](../../tests/companyRequiredParameterService.test.ts).
- **Notice and pagination:** import five customers, three missing required values. The unfiltered Viewer reports three incomplete rows even with one row per page. The notice action reveals those three records, the final row retains its marker, and row details identify each missing field. The notice disappears only when the count reaches zero.
- **Values and filters:** absent or blank values are incomplete; valid `0` and `false` are populated. Date, search, incomplete-only, and missing-parameter filters must return the correct result and total across pages. See the [value](../../tests/requiredParameterUtils.test.ts) and [Viewer query](../../tests/tableDataRequiredParameters.test.ts) tests.
- **Partial saves and rule changes:** save one of two missing values and verify the row stays incomplete until the second is filled. A new rule flags existing rows without reimporting, while removing all rules clears the warnings. Repeat this flow in an isolated environment before promotion.
