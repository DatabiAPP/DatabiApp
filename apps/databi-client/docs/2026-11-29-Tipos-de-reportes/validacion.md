# Validation: Report types in the interface

[Plan](plan.md) · [Requirements](requerimientos.md) · [Constitution](../../constitución.md)

## Evidence and acceptance criteria

### Injerencia pendiente: configuración avanzada

- [ ] Contrastar presentación de todos los tipos afectados, agrupación por cliente, filtros y moneda sin alterar los criterios existentes; ejecutar también la [matriz transversal](../../../../Servidor/docs/2026-12-17-Configuracion-avanzada-empresa/validacion.md). No ejecutado.

### Sales consolidated total regression, 2026-12-07

- [x] The [viewer interaction test](../../tests/reportAdvancedFiltersModal.test.cjs) opens the real Totals submenu and selects Consolidado (CRC). It verifies the calculated row, the unchanged native detail rows, no extra report request, and removal of the summary when unchecked. No client-side exchange-rate calculation was added.
- [x] On Windows with jsdom and mocked services, `node --test --test-name-pattern='sales totals menu displays|report viewer automatically|shared selects disable|shared filters disable' tests\reportAdvancedFiltersModal.test.cjs` passed 4/4; `npx tsc --noEmit --pretty false` passed. ESLint found no errors; the pre-existing unused `getGroupColumnKey` warning remains.
- [x] The [Server integration test](../../../../Servidor/docs/2026-11-29-Tipos-de-reportes/validacion.md#sales-consolidated-total-regression-2026-12-07) verifies the metadata produced from actual MongoDB aggregation in both customer criteria.
- [ ] Real-source browser verification remains pending: `/reportes/clientes` in the shared authenticated browser showed no eligible sources in the active company. The UI test uses synthetic amounts, not production data.

- **Sections:** the Reports home shows Clientes, Artículos, and Compras enabled. Each lists only its reports; Compras shows an empty state while it has none.
- **Controls:** a Listing shows no period, pivot, totals, or Top N. Sales shows period, comparison years, filters, grouping, totals, and Top N, but no pivot. Switching from Sales to a Listing clears the period and Top N.
- **Visible columns:** in Customer list, hide a parameter column, reload, and confirm that it stays hidden. Another user's preference is unaffected. Sales offers no parameter columns.
- **Sales customer criterion:** the viewer sends either customer-and-currency or consolidated-customer mode and includes it in saved/restored template filters. `npm run lint -- src\components\reports\ReportViewer.tsx src\i18n\es.ts` and `npx tsc --noEmit` passed; the matching Server integration test covers both calculation modes.
- [x] **Composite tooltip:** the [focused catalog-consumer test](../../tests/reportActiveTable.test.ts) passed 1/1 on Windows with Node 22.20.0: `node --test-name-pattern='localiza los subtotales de cada tabla en la ayuda del Composite de ventas' -e "require('ts-node').register({transpileOnly:true,compilerOptions:{module:'CommonJS',moduleResolution:'node',jsx:'react-jsx'}});require('tsconfig-paths').register({baseUrl:process.cwd(),paths:{'@/*':['src/*']}});require('./tests/reportActiveTable.test.ts')"` verifies compact localized subtotal labels for invoices, receipts and credit memos and that the description survives column construction. The existing [DataTable header](../../src/components/tableViewer/DataTable.tsx) renders the info icon for described columns. `npx tsc --noEmit` passed.
- [ ] **Authenticated browser:** selector interaction and template save/load were not exercised in a browser during this change.
- **Pareto Top N:** remains outside this Sales-report change; its percentage validation is not claimed as implemented here.
- [x] **Responsibility review:** the requirements link server type rules, the generic viewer and template/export behavior without redefining the report catalog in the client.
