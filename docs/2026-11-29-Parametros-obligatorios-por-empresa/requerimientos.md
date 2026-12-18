# Requirements: Company-required parameters

[Plan](plan.md) · [Validation](validacion.md) · [Constitution](../../constitución.md)

## Scope, decisions, and context

A company Admin or the application owner can configure which DATABI parameters users should populate after a QuickBooks Desktop import. Rules apply to one company and one canonical table across that company's QuickBooks connections. Missing values are a data-entry task, not a synchronization failure or a write error. Imports and authorized partial saves remain allowed.

### SharedTypes catalog

Use the QuickBooks Desktop `defaultParams` in the [SharedTypes table catalog](https://github.com/IKxvxn/databi-sharedtypes/blob/main/src/defaultTablesByExternalDb.ts) as the source of truth. Only defaults that users can populate through the existing manual or Excel workflows are eligible. The runtime catalog is authoritative; this snapshot is not a second list:

| Canonical table | Eligible keys | Calculated defaults (ineligible) |
|---|---|---|
| `Customer` | `personalIdType`, `personalId`, `personalEmail`, `contactEmail`, `country`, `location`, `postalCode`, `alias`, `consolidatedCustomer`, `economicGroup`, `clientType`, `customerType`, `geoZone`, `segment`, `zone`, `route`, `category`, `executive`, `activeAnalysis`, `contact`, `observations` | None |
| `Items` | `businessLine`, `family`, `category`, `productType`, `brand`, `supplier`, `activeAnalysis`, `VATRate`, `clientMargin` | `publicPrice`, `totalQuantity` |
| `CreditMemo`, `Invoice`, `SalesReceipt` | None | `creditMemoBilling`, `invoiceBilling`, `salesReceiptBilling`, respectively |
| Other tables, including `Vendor` | None | None |

Use canonical keys in storage and requests and aliases for display. Raw fields, source-specific custom parameters, and computed rules are out of scope. QuickBooks item source tables routed into `Items` share its rules. `location` is one selectable parameter and uses the existing geographic validation rules.

### Company Management and Data Viewer

- Company Management uses the dashboard's active company for both the profile and required parameters. There is no separate company selector or configuration without an active company. Authorized company creation remains available without an active company.
- Company Management groups **Required Parameters** as its own section inside **Advanced Settings**, not as a separate top-level tab. This visual grouping must not require `company_settings:update`: an authorized user with only `company_required_parameters:manage` must still be able to open and save this section. Preserve the existing permission checks, per-table state, and independent save path. The section shows one independent group per eligible table, with no table dropdown. Each supports individual selection, **Select All**, **Deselect All**, and explicit save. Saving no selections clears that table's rules. Report save errors, keep unsaved selections on failure, and do not carry selections or late save results into a different company or table. See [Acceso y empresa activa](../../../Cliente/databi-app/docs/2026-11-28-Acceso-y-empresas/requerimientos.md).
- The Viewer starts with all rows visible. A persistent notice above the grid reports the number of incomplete rows across the active source and table, not just the current page or search result. It stays visible during loads for that table and disappears after a successful response reports zero. The notice action clears conflicting filters to reveal the incomplete rows.
- Mark incomplete rows in the grid, including the last row. In row details, list missing parameters by display label even when they are not in the default detail layout. Authorized users can edit the row; read-only users can see what is missing without gaining edit rights. Leave bulk template upload in the toolbar, not the detail modal.
- Align the missing-parameter filter with the [import date filter](../2026-11-29-Filtro-por-fecha-de-importacion/requerimientos.md). Keep the filter label on one line and place the unchecked **Incomplete only** checkbox to the right of the dropdown. Explain how to find all incomplete records or filter by a specific parameter. These filters operate on rows and compose with search, date, and pagination; the filtered total is separate from the notice count.
- Refresh status and totals after a successful partial save. A row is complete only after its last missing value is filled; clearing a required value makes it incomplete again. If the refresh fails, show an error instead of reporting zero or marking the row complete.

### Server contract and tenant isolation

- Store one rule set per company, provider, and canonical table, with selected keys and the actor and time of the last successful change. Companies with no rules have no completeness warnings. Evaluate current rules on read, without rewriting rows or requiring a sync. A retired catalog key must be visible to administrators for removal, not presented as an unfillable task in the Viewer.
- Validate the company, table, and eligible keys on the Server. Missing means absent, `null`, blank or whitespace-only text, or an empty typed value; valid `0` and `false` count as populated. Use the same criteria for row annotations, filters, and counts. Count and filter before pagination.
- Only a tenant Admin in the target company or the owner with `company_required_parameters:manage` may read or write management settings. `company_settings:update` alone is not sufficient. The dedicated owner capability still grants API access to settings, not Viewer or row edit access, and does not add companies to the dashboard selector.
- The Viewer resolves the persisted source owner and applies the existing read and edit permissions. It exposes completeness information only for the authorized company's data, without granting settings access. See [tenant isolation and RBAC](../2026-11-28-Aislamiento-multiempresa/requerimientos.md).
