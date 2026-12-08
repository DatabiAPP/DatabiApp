# Validation: Report types in the interface

[Plan](plan.md) · [Requirements](requerimientos.md) · [Constitution](../../constitución.md)

## Evidence and acceptance criteria

- **Sections:** the Reports home shows Clientes, Artículos, and Compras enabled. Each lists only its reports; Compras shows an empty state while it has none.
- **Controls:** a Listing shows no period, pivot, totals, or Top N. Sales shows period, comparison years, filters, grouping, totals, and Top N, but no pivot. Switching from Sales to a Listing clears the period and Top N.
- **Visible columns:** in Customer list, hide a parameter column, reload, and confirm that it stays hidden. Another user's preference is unaffected. Sales offers no parameter columns.
- **Sales and Top N:** the customer criterion and Pareto percentage are sent with the request and restored from a template. A percentage outside 0–100 blocks execution with a localized message.
- [x] **Responsibility review:** the requirements link server type rules, the generic viewer and template/export behavior without redefining the report catalog in the client.
