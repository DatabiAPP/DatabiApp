# Requirements: Report types in the interface

[Plan](plan.md) · [Validation](validacion.md) · [Constitution](../../constitución.md)

## Scope, decisions, and context

The Reports area follows the report type, section, and allowed controls published by the Server. Type rules, columns, and calculations are defined in [Server report types](../../../../Servidor/docs/2026-11-29-Tipos-de-reportes/requerimientos.md). Hiding a control in the interface does not replace Server validation.

### Responsibility boundary

This feature translates server-published type capabilities into visible controls and labels.

- Classification, data inclusion, columns and business formulas belong to [Server report types](../../../../Servidor/docs/2026-11-29-Tipos-de-reportes/requerimientos.md).
- Generic table layout, caching and the shared actions of the viewer belong to [data viewer and parameters](../2026-11-28-Visor-y-parametros/requerimientos.md).
- Recipe persistence, export requests and saved-file presentation belong to [templates and export](../2026-11-28-Plantillas-y-exportacion/requerimientos.md).
- Currency conversion and partial totals belong to [base-currency consolidation](../../../../Servidor/docs/2026-11-28-Consolidacion-monetaria/requerimientos.md); the client only renders the returned state.

### Sections

- The Reports home shows **Clientes**, **Artículos** (formerly `Inventario`), and **Compras** (formerly `Proveedores`), all enabled.
- Each section lists only the reports whose catalog section matches. A section with no reports, such as Compras until its reports are defined, shows an empty state instead of an error.

### Controls

- Show period, comparison years, filters, grouping, column pivot, totals, Top N, and visible columns only when the selected report allows them. Switching reports clears values the new report does not allow.
- Listing and No sales reports offer every field and parameter of the main table under **Más acciones → Columnas visibles**. Hidden columns are saved as a user preference per source and report through the existing view-preference service and restored on the next visit.
- Sales keeps **Columnas visibles** with its standard columns only, without parameters or pivot.
- Sales does not expose table-parameter filters or grouping dimensions for now; it keeps its fixed customer/currency rows and existing period and currency controls.
- The displayed report name is **Ventas por cliente**.
- Before running Sales, the user chooses **Cliente consolidado** or **Cliente (Moneda)**. The choice is saved with templates.
- **Más acciones → Totales → Consolidado (CRC)** is independent from the Sales customer criterion. It displays the calculated CRC summary from the Server's `_homeCurrency` metadata even in Cliente (Moneda), without changing detail amounts or grouping; missing conversions retain the existing approximate/unavailable presentation.
- The composite **Monto Venta** column shows the existing header info icon. Its tooltip shows a compact localized subtotal expression for invoices and sales receipts minus credit memos, without exposing raw field paths.
- Top N lets the user choose best or worst, then either a row count or a Pareto percentage. The percentage must be greater than 0 and at most 100.
- Payment rate is displayed with a percent sign. An empty rate is shown as empty, not as `0 %`.

User-facing labels, help, and errors are stored in the Client locale.
