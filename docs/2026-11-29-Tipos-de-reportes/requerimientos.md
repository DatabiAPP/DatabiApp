# Requirements: Report types in the interface

[Plan](plan.md) · [Validation](validacion.md) · [Constitution](../../constitución.md)

## Scope, decisions, and context

The Reports area follows the report type, section, and allowed controls published by the Server. Type rules, columns, and calculations are defined in [Server report types](../../../DATABI-Server/docs/2026-11-29-Tipos-de-reportes/requerimientos.md). Hiding a control in the interface does not replace Server validation.

### Sections

- The Reports home shows **Clientes**, **Artículos** (formerly `Inventario`), and **Compras** (formerly `Proveedores`), all enabled.
- Each section lists only the reports whose catalog section matches. A section with no reports, such as Compras until its reports are defined, shows an empty state instead of an error.

### Controls

- Show period, comparison years, filters, grouping, column pivot, totals, Top N, and visible columns only when the selected report allows them. Switching reports clears values the new report does not allow.
- Listing and No sales reports offer every field and parameter of the main table under **Más acciones → Columnas visibles**. Hidden columns are saved as a user preference per source and report through the existing view-preference service and restored on the next visit.
- Sales keeps **Columnas visibles** with its standard columns only, without parameters or pivot.
- Before running Sales, the user chooses **Cliente consolidado** or **Cliente (Moneda)**. The choice is saved with templates.
- Top N lets the user choose best or worst, then either a row count or a Pareto percentage. The percentage must be greater than 0 and at most 100.
- Payment rate is displayed with a percent sign. An empty rate is shown as empty, not as `0 %`.

User-facing labels, help, and errors are stored in the Client locale.
