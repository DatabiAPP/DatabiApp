# Requirements: Report types

[Plan](plan.md) · [Validation](validacion.md) · [Constitution](../../constitución.md)

## Scope, decisions, and context

Each QuickBooks Desktop report belongs to exactly one type: **Listing**, **No sales**, **Billing**, **Sales**, or **Transaction**. The type determines the default columns, built-in criteria, and allowed controls. The Server publishes the type, section, and allowed controls in the report catalog and rejects requests that use a disallowed control. The Client renders only those controls; see [Client report types](../../../DATABI-Client/docs/2026-11-29-Tipos-de-reportes/requerimientos.md). Existing permissions, [tenant isolation](../2026-11-28-Aislamiento-multiempresa/requerimientos.md), [templates](../2026-11-28-Plantillas-y-archivos/requerimientos.md), and exports remain in effect.

### Sections

- Reports are grouped into three sections: **Customers** (`Clientes`), **Items** (`Artículos`, formerly `Inventario`), and **Purchases** (`Compras`, formerly `Proveedores`). Inventory and items are the same domain.
- Each catalog entry declares one section. All three sections are enabled. Purchases has no assigned report yet; its reports are pending stakeholder definition.

### Allowed controls by type

| Control | Listing | No sales | Billing | Sales | Transaction |
|---|---|---|---|---|---|
| Sections | Customers, Items | Customers, Items | Customers | Customers | Pending |
| Period (start and end date) | No | Yes | Yes | Yes | Pending |
| Comparison years | No | No | Pending | Yes | Pending |
| Filter by parameters | Yes | Yes | Pending | Yes | Pending |
| Group by parameters | Yes | Yes | Pending | Yes | Pending |
| Column pivot | No | No | Pending | No | Pending |
| Totals | No | No | Yes | Yes | Pending |
| Top N | No | No | Yes | Yes | Pending |
| Visible columns | Fields and parameters | Fields and parameters | Pending | Standard columns only | Pending |

- **Fields and parameters** means that visible-column choices include every non-configuration field and every reportable parameter of the report's main table, not just the default columns.
- Filter and group options include at least the parameters of the report's main table. Sales should also offer Customer and Items parameters when both tables are available.

### Listing

- **Customer list** default columns: Customer ID (`Id`), Customer code (`Name`), Full name, Active, Phone, Billing email (`Email`), and Currency. The remaining Customer fields and parameters, including the contact email (`contactEmail`), are available as visible columns.
- **Item list** default columns: Item ID, Item code, Sales description, Sales price, Quantity on hand, Active, Public price, and Total quantity. Public price and Total quantity are the existing calculated Items defaults. The remaining Items fields and parameters are available as visible columns.
- A listing has no date period. It shows the current table state with the selected filters and grouping.

### No sales

- **Customers without sales:** Alias, Customer, Last purchase, and Last purchase amount. The amount is the total, with taxes, of the customer's most recent invoice or sales receipt. Include only customers whose DATABI `activeAnalysis` parameter is active.
- **Items without sales:** Code, Description, Last sale date, Last sale quantity, Last purchase date, and Last purchase quantity. Sales come from invoice and sales receipt lines; purchases come from vendor bill lines (`BillLineItem`). Include only items whose `activeAnalysis` parameter is active and whose quantity on hand is greater than zero.
- A row qualifies when it has no sale in the selected period. Last-activity values may fall before the period; an empty value means no recorded activity.

### Billing: billing and payments

Customer section only. Columns: Customer, Billed amount, Paid amount, and Payment rate.

- Rows use the **Consolidated customer** criterion. Customers without a consolidated value are reported as themselves.
- All amounts are in CRC using the [home-currency consolidation](../2026-11-28-Consolidacion-monetaria/requerimientos.md). A missing conversion is reported, not treated as zero.
- **Billed amount** equals total invoices plus total electronic tickets (sales receipts) minus total credit memos dated in the period.
- **Paid amount** is the total of customer payments dated in the period. Payments are not matched to invoices issued in the same period.
- **Payment rate** equals `(Paid amount / Billed amount) × 100`, displayed with a percent sign. When the billed amount is zero, display an empty value, not an infinite or zero rate.

### Sales: sales by customer

Customer section only. Columns: Currency, Customer, and Sales amount.

- **Sales amount** equals the invoice and sales receipt subtotals, excluding taxes and minus discounts, minus credit memos dated in the period.
- The user selects the customer criterion before running the report:
  - **Consolidated customer:** one row per consolidated customer, converted to CRC.
  - **Customer (Currency):** one row per customer and original currency, without conversion.
- Advanced filters include the period, start and end dates, comparison years, and any parameter included in the report.
- Visible columns are limited to the standard report columns; parameters are not added as columns.

### Top N

Where allowed, Top N supports:

- Best or worst N rows by the report's main amount.
- A Pareto percentage: the best or worst rows that together account for X% of the total main amount.

Top N applies after filters and before totals are displayed. Ties at the cutoff are included.

### Transaction

Transaction reports include all concepts and parameters for Customers or Items. Their reports, columns, and controls are pending stakeholder definition. Until then, no report changes to this type.

### Existing report classification

| Current report | Type | Section |
|---|---|---|
| `customer-list` | Listing | Customers |
| `item-list` | Listing | Items |
| `customers-without-sales` | No sales | Customers |
| `items-without-sales` | No sales | Items |
| `billing-payments-by-customer` | Billing | Customers |
| `sales` | Sales; replaces the current date-based sales report | Customers |
| `invoices`, `total-billing`, `accounts-receivable-aging`, `item-costs` | Pending stakeholder decision | Unchanged |

### Open questions

- Which reports are Transaction reports, and what controls do they allow?
- Which reports belong to Purchases?
- For Billing: are filters, grouping, comparison years, pivot, and parameter columns allowed?
- How do QuickBooks discount lines map to the discount deduction in Sales?
