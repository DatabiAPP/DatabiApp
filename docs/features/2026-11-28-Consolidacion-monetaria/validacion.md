# Validación: Consolidación monetaria

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | [Requerimientos](requerimientos.md) | **Validación** | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Estado

**Implementación local de Etapa 1 completada y verificada con pruebas automatizadas; validación en navegador autenticado con datos reales de QuickBooks y cierre completo de la matriz cruzada siguen pendientes.**

## Evidencia histórica (previa a Etapa 1)

- **Pruebas locales anteriores:** `npm test` pasó (203/203), incluidos montos en moneda base, comparación y formatos de exportación. La suite separada `npm run test:indicators` tuvo un fallo por la forma esperada de una fila Composite (`customerId` y `consolidatedCustomer`).
- **No ejecutado en navegador:** conciliar importes de prueba en moneda local y extranjera, incluyendo signo y tasa faltante, entre pantalla y exportación.
- [x] **Revisión documental:** la responsabilidad de conversión queda separada de tipos de reportes, configuración avanzada, visor/parámetros, sincronización y presentación/exportación; los enlaces locales se comprobaron.

## Evidencia Etapa 1 (implementación local, 2026-12-22)

- **SharedTypes:** `pnpm --filter './packages/sharedtypes' exec tsup --clean`, `run typecheck` y `run test` → **59/59 pass** (incluye [baseCurrencyContract.test.cjs](../../../packages/sharedtypes/tests/baseCurrencyContract.test.cjs) y `featureDocs.test.cjs`).
- **Servidor (typecheck y suite focalizada):**
  - `pnpm --filter './apps/databi-server' run typecheck` → **exit 0**.
  - `pnpm --filter './apps/databi-server' exec node --import tsx --test --test-concurrency=2 tests/companyCurrencyRules.test.ts tests/itemTypeReadFilter.test.ts tests/tableBaseCurrency.test.ts tests/indicatorQueryService.test.ts tests/companyAdvancedSettings.test.ts tests/companyAdvancedSettingsService.test.ts` → **38/38 pass** (incluye los 7 subtests de [tableBaseCurrency.test.ts](../../../apps/databi-server/tests/tableBaseCurrency.test.ts) y los 8 subtests de [itemTypeReadFilter.test.ts](../../../apps/databi-server/tests/itemTypeReadFilter.test.ts)).
  - En una ejecución previa del lote ampliado también pasaron `homeCurrency.test.ts`, `companyCurrencyReports.test.ts`, `reportCompanyCurrencyStrategies.test.ts`, `tableDataRequiredParameters.test.ts` y `featureDocs.test.cjs`.
- **Cliente (typecheck, ESLint y pruebas focalizadas):**
  - `pnpm --filter './apps/databi-client' run typecheck` → **exit 0**.
  - `pnpm --filter './apps/databi-client' exec eslint src/hooks/useTableViewer.ts` → **exit 0**.
  - `pnpm --filter './apps/databi-client' exec node --test tests/baseCurrencyViewer.test.cjs tests/companyCurrencyPresentation.test.cjs tests/dataTable.test.cjs tests/featureDocs.test.cjs` → **49/49 pass**.
- **Pendiente / no ejecutado:** verificación en navegador autenticado (`playwright-cli` no instalado en este equipo), conciliación con una fuente QuickBooks real que tenga `ExchangeRate` y moneda configurados, suite completa de servidor (`npm test`) y suite completa de exportaciones/plantillas.

## Matriz de criterios — Etapa 1 (conversión multimoneda en ventas)

- [x] **AC-01 (6 tablas en lectura):** cubierto por [tableBaseCurrency.test.ts](../../../apps/databi-server/tests/tableBaseCurrency.test.ts) (`Invoice`, `InvoiceLineItem`, `CreditMemo`, `CreditMemoLineItem`, `SalesReceipt`, `SalesReceiptLineItem` exponen `amountInBaseCurrency` sin mutar documentos importados).
- [x] **AC-02 (`consolidatedCustomer` true y false):** cubierto en [tableBaseCurrency.test.ts](../../../apps/databi-server/tests/tableBaseCurrency.test.ts) y [reportCompanyCurrencyStrategies.test.ts](../../../apps/databi-server/tests/reportCompanyCurrencyStrategies.test.ts).
- [x] **AC-03 (conversión verificable CRC, USD y EUR):** cubierto en [companyCurrencyRules.test.ts](../../../apps/databi-server/tests/companyCurrencyRules.test.ts) y [tableBaseCurrency.test.ts](../../../apps/databi-server/tests/tableBaseCurrency.test.ts).
- [x] **AC-04 (candado constitucional):** cubierto en [companyCurrencyRules.test.ts](../../../apps/databi-server/tests/companyCurrencyRules.test.ts) y [tableBaseCurrency.test.ts](../../../apps/databi-server/tests/tableBaseCurrency.test.ts) (`sourceHomeCurrency !== baseCurrency` y `currencyWasLinked: true` devuelven `null` / `unsupported`).
- [x] **AC-05 (regla `SalesReceipt`):** cubierto en [tableBaseCurrency.test.ts](../../../apps/databi-server/tests/tableBaseCurrency.test.ts) y [homeCurrency.test.ts](../../../apps/databi-server/tests/homeCurrency.test.ts) (`TotalAmountInHomeCurrency` prioritario solo en total de `SalesReceipt`, fallback a `ExchangeRate`, líneas siempre por `ExchangeRate` del padre).
- [x] **AC-06 (casos borde de detalle y tasa):** cubierto en [tableBaseCurrency.test.ts](../../../apps/databi-server/tests/tableBaseCurrency.test.ts) (líneas huérfanas, sin FK, tabla resumen ausente, tasa faltante/0/negativa/no numérica, `Amount = 0`, negativos).
- [x] **AC-07 (monomoneda y moneda desconocida):** cubierto en [tableBaseCurrency.test.ts](../../../apps/databi-server/tests/tableBaseCurrency.test.ts).
- [x] **AC-08 (aislamiento multifuente en `$lookup`):** cubierto en [tableBaseCurrency.test.ts](../../../apps/databi-server/tests/tableBaseCurrency.test.ts) (dos fuentes del mismo tenant con igual `Invoice.Id` no mezclan encabezados); validación HTTP real entre tenants sigue pendiente en matriz cruzada.
- [x] **AC-09 (inmutabilidad y rendimiento):** cubierto en [tableBaseCurrency.test.ts](../../../apps/databi-server/tests/tableBaseCurrency.test.ts) (`createVirtualParam` rechaza con 400, excluido de parámetros obligatorios, `$lookup` diferido tras `$limit` sin filtro/orden, hidratación post-`$facet` con `$documents` cuando hay `itemStages`).
- [ ] **AC-10 (UI y exportaciones):** unitarios de visor, etiqueta `Monto <baseCurrency>`, orden junto a la métrica principal y formato en verde ([baseCurrencyViewer.test.cjs](../../../apps/databi-client/tests/baseCurrencyViewer.test.cjs), [companyCurrencyPresentation.test.cjs](../../../apps/databi-client/tests/companyCurrencyPresentation.test.cjs)); pendiente comprobación en navegador autenticado y conciliación de exportaciones con datos reales. Informe de auditoría movido fuera de la carpeta fechada a [auditoria-datos-qb-no-convertibles.md](../../auditoria-datos-qb-no-convertibles.md).

### Injerencia pendiente: configuración avanzada

- [ ] Validar moneda base por empresa y moneda local por conexión, preservación de importes/datos históricos, exclusiones sin borrado, vínculos dirigidos sin conversión y agrupación por cliente. Una discrepancia confirmada no debe producir conversión implícita.
- [ ] Para `sourceHomeCurrency !== baseCurrency` y tasas/datos ausentes, verificar que ningún cálculo se etiquete falsamente ni invente una conversión, total o cero; usar estado `unsupported` / `missing-data` / `invalid-data` según el contrato.
- [ ] Ejecutar esta matriz, los criterios vigentes de los propietarios de reportes y la [validación cruzada](../2026-12-17-Configuracion-avanzada-empresa/validacion.md); no ejecutado para Etapa 1 ni para la decisión aprobada.

## Validación cruzada obligatoria

| Spec dependiente | Validación pendiente |
| --- | --- |
| Configuración avanzada por empresa | [validacion.md](../2026-12-17-Configuracion-avanzada-empresa/validacion.md): compatibilidad `sourceHomeCurrency === baseCurrency` vs bloqueo `unsupported` en discrepancia, `multiCurrency` y `consolidatedCustomer`. |
| Clientes, artículos y contratos de QuickBooks | [validacion.md](../2026-11-28-Clientes-y-articulos/validacion.md): llaves de relación, selectabilidad Skyvia y alias/metadatos `amountInBaseCurrency` en SharedTypes. |
| Visor y parámetros por empresa | [validacion.md](../2026-11-29-Parametros-obligatorios-por-empresa/validacion.md): columna de solo lectura, `$lookup` diferido, exclusión de parámetros obligatorios y `null` vs `0`. |
| Reportes | [validacion.md](../2026-11-28-Reportes/validacion.md): motor unificado, `baseCurrency` sin `CRC` hardcodeado y consistencia con `tableDataService`. |
| Tipos de reportes | [validacion.md](../2026-11-29-Tipos-de-reportes/validacion.md): etiquetas `baseCurrency`, `Billing` y `Sales` con `consolidatedCustomer` activo e inactivo. |
| Plantillas, archivos y exportaciones | [validacion.md](../2026-11-28-Plantillas-y-archivos/validacion.md): preservación de valores/estados `null` vs `0` y etiqueta `baseCurrency` sin FX en cliente/exportador. |
| Observabilidad de sincronización | [validacion.md](../2026-11-28-Observabilidad-de-sincronizacion/validacion.md): no mutación en sync (`pLimit` / `insertOnly`) y aviso de campos `ExchangeRate` / moneda requeridos en conexiones existentes. |
