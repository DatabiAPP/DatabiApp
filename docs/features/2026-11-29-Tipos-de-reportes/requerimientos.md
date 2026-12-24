# Requerimientos: Tipos de reportes

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | **Requerimientos** | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Requirements: Report types in the interface

### Scope, decisions, and context

The Reports area follows the report type, section, and allowed controls published by the Server. Type rules, columns, and calculations are defined in Server report types. Hiding a control in the interface does not replace Server validation.

#### Responsibility boundary

This feature translates server-published type capabilities into visible controls and labels.

- Classification, data inclusion, columns and business formulas belong to Server report types.
- Generic table layout, caching and the shared actions of the viewer belong to [data viewer and parameters](../2026-11-29-Parametros-obligatorios-por-empresa/requerimientos.md).
- Recipe persistence, export requests and saved-file presentation belong to [templates and export](../2026-11-28-Plantillas-y-archivos/requerimientos.md).
- Currency conversion and partial totals belong to [base-currency consolidation](../2026-11-28-Consolidacion-monetaria/requerimientos.md); the client only renders the returned state.

#### Sections

- The Reports home shows **Clientes**, **Artículos** (formerly `Inventario`), and **Compras** (formerly `Proveedores`), all enabled.
- Each section lists only the reports whose catalog section matches. A section with no reports, such as Compras until its reports are defined, shows an empty state instead of an error.

#### Controls

- Show period, comparison years, filters, grouping, column pivot, totals, Top N, and visible columns only when the selected report allows them. Switching reports clears values the new report does not allow.
- Listing and No sales reports offer every field and parameter of the main table under **Más acciones → Columnas visibles**. Hidden columns are saved as a user preference per source and report through the existing view-preference service and restored on the next visit.
- Sales keeps **Columnas visibles** with its standard columns only, without parameters or pivot.
- Sales does not expose table-parameter filters or grouping dimensions for now; it keeps its fixed customer/currency rows and existing period and currency controls.
- The displayed report name is **Ventas por cliente**.
- Before running Sales, the user chooses **Cliente consolidado** or **Cliente (Moneda)**. The choice is saved with templates.
- **Más acciones → Totales → Consolidado (moneda base, CRC por defecto)** is independent from the Sales customer criterion. It displays the calculated `baseCurrency` summary from the Server's `_homeCurrency` metadata even in Cliente (Moneda), without changing detail amounts or grouping; missing or unsupported conversions retain the existing approximate/unavailable presentation.
- The composite **Monto Venta** column shows the existing header info icon. Its tooltip shows a compact localized subtotal expression for invoices and sales receipts minus credit memos, without exposing raw field paths.
- Top N lets the user choose best or worst, then either a row count or a Pareto percentage. The percentage must be greater than 0 and at most 100.
- Payment rate is displayed with a percent sign. An empty rate is shown as empty, not as `0 %`.

User-facing labels, help, and errors are stored in the Client locale.

## Backend (BE) — Requirements: Report types

### Scope, decisions, and context

Each QuickBooks Desktop report belongs to exactly one type: **Listing**, **No sales**, **Billing**, **Sales**, or **Transaction**. The type determines the default columns, built-in criteria, and allowed controls. The Server publishes the type, section, and allowed controls in the report catalog and rejects requests that use a disallowed control. The Client renders only those controls; see Client report types. Existing permissions, [tenant isolation](../2026-11-28-Acceso-y-empresas/requerimientos.md), [templates](../2026-11-28-Plantillas-y-archivos/requerimientos.md), and exports remain in effect.

#### Responsibility boundary

This feature owns report meaning and catalog declarations; it does not own the transport or UI implementation.

- API routes, source authorization, provider lookup and strategy execution belong to [API and report rules](../2026-11-28-Reportes/requerimientos.md).
- Document selection, population, period, grouping, formulas and missing-data semantics belong here.
- Currency conversion and the `_homeCurrency` partial-result contract belong to [base-currency consolidation](../2026-11-28-Consolidacion-monetaria/requerimientos.md).
- Saved recipes and generated-file lifecycle belong to [templates and report files](../2026-11-28-Plantillas-y-archivos/requerimientos.md).
- Visible labels and control layout belong to client report types.

#### Sections

- Reports are grouped into three sections: **Customers** (`Clientes`), **Items** (`Artículos`, formerly `Inventario`), and **Purchases** (`Compras`, formerly `Proveedores`). Inventory and items are the same domain.
- Each catalog entry declares one section. All three sections are enabled. Purchases has no assigned report yet; its reports are pending stakeholder definition.

#### Allowed controls by type

| Control | Listing | No sales | Billing | Sales | Transaction |
|---|---|---|---|---|---|
| Sections | Customers, Items | Customers, Items | Customers | Customers | Pending |
| Period (start and end date) | No | Yes | Yes | Yes | Pending |
| Comparison years | No | No | Pending | Yes | Pending |
| Filter by parameters | Yes | Yes | Pending | No | Pending |
| Group by parameters | Yes | Yes | Pending | No | Pending |
| Column pivot | No | No | Pending | No | Pending |
| Totals | No | No | Yes | Yes | Pending |
| Top N | No | No | Yes | Yes | Pending |
| Visible columns | Fields and parameters | Fields and parameters | Pending | Standard columns only | Pending |

- **Fields and parameters** means that visible-column choices include every non-configuration field and every reportable parameter of the report's main table, not just the default columns.
- Parameter filters and grouping are only offered when the strategy can apply the dimension and include it in report rows; numeric measures alone are not grouping dimensions.

#### Listing

- **Customer list** default columns: Customer ID (`Id`), Customer code (`Name`), Full name, Active, Phone, Billing email (`Email`), and Currency. The remaining Customer fields and parameters, including the contact email (`contactEmail`), are available as visible columns.
- **Item list** default columns: Item ID, Item code, Sales description, Sales price, Quantity on hand, Active, Public price, and Total quantity. Public price and Total quantity are the existing calculated Items defaults. The remaining Items fields and parameters are available as visible columns.
- A listing has no date period. It shows the current table state with the selected filters and grouping.

#### No sales

- **Customers without sales:** Alias, Customer, Last purchase, and Last purchase amount. The amount is the total, with taxes, of the customer's most recent invoice or sales receipt. Include only customers whose DATABI `activeAnalysis` parameter is active.
- **Items without sales:** Code, Description, Last sale date, Last sale quantity, Last purchase date, and Last purchase quantity. Sales come from invoice and sales receipt lines; purchases come from vendor bill lines (`BillLineItem`). Include only items whose `activeAnalysis` parameter is active and whose quantity on hand is greater than zero.
- A row qualifies when it has no sale in the selected period. Last-activity values may fall before the period; an empty value means no recorded activity.

#### Billing: billing and payments

Customer section only. Columns: Customer, Billed amount, Paid amount, and Payment rate.

- The report is published only when the selected source has Invoice and one configured payment table: ReceivePayment, Payment, or CustomerPayment. SalesReceipt and CreditMemo contribute when they are configured in the source; an absent optional table is not fabricated.
- Rows use the **Consolidated customer** criterion. Customers without a consolidated value are reported as themselves. Every document that resolves to the same consolidated value contributes to one row.
- All amounts are in the company's configured `baseCurrency` (defaulting to CRC) using [base-currency consolidation](../2026-11-28-Consolidacion-monetaria/requerimientos.md). In multi-currency databases, conversion applies whether `consolidatedCustomer` is enabled or not (`consolidatedCustomer` controls customer grouping, not whether foreign-currency conversion runs). Conversion is authorized only when `sourceHomeCurrency === baseCurrency` and `!currencyWasLinked`; a missing or unsupported conversion is reported, not treated as zero.
- **Billed amount** equals total invoices plus total electronic tickets (sales receipts) minus total credit memos dated in the period.
- **Paid amount** is the total of customer payments dated in the period. Payments are not matched to invoices issued in the same period.
- Customers with payments but no billing in the period remain in the result with billed amount zero and an empty rate. Customers with billing but no payments have paid amount zero.
- **Payment rate** equals `(Paid amount / Billed amount) × 100`, displayed with a percent sign. When billed amount is zero or any required amount is not recoverable, display an empty value.

#### Sales: sales by customer

Customer section only. Columns: Currency, Customer, and Sales amount.

- The published Spanish name is **Ventas por cliente**.
- **Sales amount** equals the net pre-tax amount of invoices and sales receipts minus credit memos dated in the period.
- Calculate each document's pre-tax amount from its final total, then add invoices and sales receipts and subtract credit memos. Discounts already reflected in the final amount count once; do not deduct them again.
- QuickBooks documents transaction totals as including allowances and taxes, and its discount guidance confirms that discounts reduce the amount due ([transaction totals](https://static.developer.intuit.com/sdkdocs/qbv3doc/ippdotnetdevkitv3/html/e8c2a0c6-db71-bae2-037b-7c22765cf169.htm), [discount items](https://quickbooks.intuit.com/learn-support/en-us/help-article/accounting-bookkeeping/using-discount-item-invoice/L3qcpBFDR_US_en_US)). The report recovers a missing amount component when the available transaction fields allow it; the connector mapping still needs validation with representative imported documents.
- The user selects the customer criterion before running the report:
  - **Consolidated customer:** one row per consolidated customer, converted to the company's configured `baseCurrency` (defaulting to CRC).
  - **Customer (Currency):** one row per customer and original currency, without conversion.
- Both customer criteria retain document-based `baseCurrency` valuation in `_homeCurrency` regardless of whether `consolidatedCustomer` is enabled. In Customer (Currency), this metadata feeds the independent **Totals → Consolidated (`baseCurrency`)** row without changing native row amounts or customer grouping. Recoverable partial amounts retain their missing-conversion or `unsupported` reasons; no average or implicit exchange rate is invented.
- For now, the report has no additional parameter-based filters or grouping. The period and existing currency/search controls remain available; customer and currency remain the report's fixed row dimensions.
- Visible columns are limited to the standard report columns; parameters are not added as columns.
- The Monto Venta tooltip uses the compact technical label **Subtotal** for each document type. This describes the net pre-tax amount; it does not imply that execution relies on the imported `Subtotal` field.

#### Top N

Where allowed, Top N supports:

- Best or worst N rows by the report's main amount.
- A Pareto percentage: the best or worst rows that together account for X% of the total main amount.

Top N applies after filters and before totals are displayed. Ties at the cutoff are included.

#### Transaction

Transaction reports include all concepts and parameters for Customers or Items. Their reports, columns, and controls are pending stakeholder definition. Until then, no report changes to this type.

#### Existing report classification

| Current report | Type | Section |
|---|---|---|
| `customer-list` | Listing | Customers |
| `item-list` | Listing | Items |
| `customers-without-sales` | No sales | Customers |
| `items-without-sales` | No sales | Items |
| `billing-payments-by-customer` | Billing | Customers |
| `sales` | Sales; replaces the current date-based sales report | Customers |
| `invoices`, `total-billing`, `accounts-receivable-aging`, `item-costs` | Pending stakeholder decision | Unchanged |

#### Open questions

- Which reports are Transaction reports, and what controls do they allow?
- Which reports belong to Purchases?
- When `consolidatedCustomer` is disabled, should **Ventas por cliente** (`Sales`) also offer a base-currency-converted individual-customer mode alongside **Customer (Currency)**?
