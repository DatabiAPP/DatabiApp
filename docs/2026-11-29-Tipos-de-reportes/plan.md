# Plan: Report types

[Requirements](requerimientos.md) · [Validation](validacion.md) · [Constitution](../../constitución.md)

## Implementation and rollout

1. In SharedTypes, add the report type, section, and allowed controls to `ReportDefinition` in the [report contract](../../../databi-sharedtypes/src/reports.ts). Add the Sales customer criterion and the Pareto Top N mode to the request contract.
2. Declare type, section, and controls in each strategy registered by the [QuickBooks Desktop provider](../../reports/origins/quickbooksDesktop/reportProvider.ts). Validate requests against the declared controls in the [report registry](../../reports/reportRegistry.ts) and return a localized error through `getServerTexts()`.
3. Extend `enrichReportCatalog` to publish all non-configuration fields and reportable parameters of the main table as visible-column options for Listing and No sales. Sales publishes standard columns only.
4. Update the strategies:
   - [Customer list](../../reports/strategies/customerListReportStrategy.ts) and [item list](../../reports/strategies/itemListReportStrategy.ts) use the new default columns; map them to `Customer` and `Items` fields such as `Id`, `Name`, `FullName`, `IsActive`, `Phone`, `Email`, `CurrencyName`, `SalesDesc`, `SalesPrice`, and `QuantityOnHand`.
   - [Customers without sales](../../reports/strategies/customersWithoutSalesReportStrategy.ts) and [items without sales](../../reports/strategies/itemsWithoutSalesReportStrategy.ts) add last-activity columns, the `activeAnalysis` criterion, and the positive-inventory criterion for items. Item purchases use `Bill` and `BillLineItem`.
   - [Billing and payments](../../reports/strategies/billingPaymentsByCustomerReportStrategy.ts) adds sales receipts, subtracts credit memos, and consolidates in CRC.
   - [Sales](../../reports/strategies/salesReportStrategy.ts) becomes sales by customer with subtotal net of discounts and both customer criteria.
5. Implement Top N and Pareto ranking in a shared Server utility so all allowed reports use the same cutoff and tie rule.
6. Change Transaction and Purchases reports only after stakeholders define them. Saved templates that reference a removed control should open with that control cleared and a visible notice, not fail silently.
