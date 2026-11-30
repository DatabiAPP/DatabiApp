# Validation: Report types

[Plan](plan.md) · [Requirements](requerimientos.md) · [Constitution](../../constitución.md)

## Evidence and acceptance criteria

- **Catalog:** every published report has one type and one section. Each classified report's allowed controls match the requirements matrix. Requests with a disallowed control, such as a pivot or period in a Listing, return a validation error.
- **Visible columns:** the Customer and Items listings expose every non-configuration field and reportable parameter of their table. Sales exposes only its standard columns.
- **No sales:** a customer with an inactive `activeAnalysis` value, or an item with zero inventory, is excluded. A sale on the last day of the period excludes the row. Last-activity columns may show dates before the period.
- **Billing:** with invoices, a sales receipt, and a credit memo in CRC and another currency, Billed amount equals invoices plus receipts minus credit memos in CRC. A payment in the period for an invoice from an earlier period counts as paid. Zero billing shows an empty payment rate. Customers sharing a consolidated customer appear in one row.
- **Sales:** taxes are excluded and discounts deducted. Consolidated customer mode produces one CRC row per consolidated customer; Customer (Currency) mode produces one row per customer and original currency.
- **Top N:** best and worst N return the expected rows; Pareto at 80% returns the minimum set of rows reaching 80% of the total. Ties at the cutoff are included.
- **Regression:** unclassified reports keep their current behavior. Existing templates open without errors.
