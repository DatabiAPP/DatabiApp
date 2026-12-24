# Plan: Consolidación monetaria

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

**Plan** | [Requerimientos](requerimientos.md) | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Implementación vigente

1. La [valoración de QuickBooks Desktop](../../../apps/databi-server/reports/origins/quickbooksDesktop/homeCurrency.ts) calcula montos en moneda base para tablas resumen (esquema heredado `CRC ← USD`) y representa los datos de conversión faltantes.
2. Los [helpers de agregación](../../../apps/databi-server/reports/homeCurrency.ts) proyectan valores y combinan los resultados por grupos.
3. Las [estrategias de origen](../../../apps/databi-server/reports/origins/quickbooksDesktop/reportProvider.ts) utilizan el contrato de reportes para suministrar columnas y valores.
4. [x] Mantener en este paquete la valoración y los datos parciales; delegar los documentos incluidos y el significado del reporte a Tipos de reportes y el formato a Plantillas.

## Plan — Etapa 1 (transacciones de ventas en tablas y reportes)

Implementado localmente y cubierto con pruebas automatizadas; la verificación en navegador autenticado con datos reales y la validación cruzada completa siguen pendientes.

1. [x] **SharedTypes (contrato público):** declarar `AMOUNT_IN_BASE_CURRENCY_FIELD`, `BASE_CURRENCY_AMOUNT_ALIAS_ES` (fallback estático), `formatBaseCurrencyAmountLabel(baseCurrency)` (`Monto <baseCurrency>`) y `quickBooksDesktopBaseCurrencySalesTables` para las 6 tablas de Etapa 1 (`Invoice`, `InvoiceLineItem`, `CreditMemo`, `CreditMemoLineItem`, `SalesReceipt`, `SalesReceiptLineItem`) en [currencies.ts](../../../packages/sharedtypes/src/currencies.ts), [tableAliases.ts](../../../packages/sharedtypes/src/tableAliases.ts) e [index.ts](../../../packages/sharedtypes/src/index.ts), preservando compatibilidad hacia atrás y sin incluir el campo en `defaultParams`.
2. [x] **Backend — motor unificado de valoración QuickBooks:** en [homeCurrency.ts](../../../apps/databi-server/reports/origins/quickbooksDesktop/homeCurrency.ts), [originStrategyHandlers.ts](../../../apps/databi-server/externalDbHelpers/originStrategyHandlers.ts) y [quickBooksDesktopHandler.ts](../../../apps/databi-server/externalDbHelpers/quickBooksDesktopHandler.ts):
   - generalizar la conversión verificable a cualquier moneda extranjera permitida → `baseCurrency`, **estrictamente cuando `sourceHomeCurrency === baseCurrency` y `!currencyWasLinked`**;
   - conservar `null` con motivo `unsupported` cuando `sourceHomeCurrency !== baseCurrency` o `currencyWasLinked === true` (o moneda desconocida);
   - mantener prioridad de `SalesReceipt.TotalAmountInHomeCurrency` únicamente para el total de `SalesReceipt` con fallback a `ExchangeRate`, sin tasas implícitas;
   - añadir `TableBaseCurrencyStrategy` con registro declarativo y valoración de líneas de detalle (`InvoiceLineItem`, `CreditMemoLineItem`, `SalesReceiptLineItem`) mediante `$lookup` aislado por `externalDbId` y tenant.
3. [x] **Backend — tablas de datos (`tableDataService`) y resguardo de parámetros:** en [tableDataService.ts](../../../apps/databi-server/services/tableDataService.ts), [companyAdvancedSettingsService.ts](../../../apps/databi-server/services/companyAdvancedSettingsService.ts) y [virtualParamService.ts](../../../apps/databi-server/services/virtualParamService.ts):
   - exponer `amountInBaseCurrency` en esquema y filas de las 6 tablas de Etapa 1 con etiqueta dinámica `Monto <baseCurrency>` (p. ej., `Monto CRC`);
   - aplicar la conversión en multimoneda tanto con `consolidatedCustomer: true` como `false`, y filtrar monedas ajenas sin borrado en monomoneda;
   - aplazar el `$lookup` después de `$skip` / `$limit` cuando no haya filtro/búsqueda/orden sobre el campo (y usar hidratación post-`$facet` con `$documents` cuando hay `itemStages` para no releer la colección);
   - bloquear `amountInBaseCurrency` como campo reservado en `virtualParamService` (no editable ni parámetro obligatorio).
4. [x] **Backend — reportes:** verificada la compatibilidad de los reportes existentes ([salesReportStrategy.ts](../../../apps/databi-server/reports/strategies/salesReportStrategy.ts), [billingPaymentsByCustomerReportStrategy.ts](../../../apps/databi-server/reports/strategies/billingPaymentsByCustomerReportStrategy.ts), [invoiceReportStrategy.ts](../../../apps/databi-server/reports/strategies/invoiceReportStrategy.ts), [totalBillingReportStrategy.ts](../../../apps/databi-server/reports/strategies/totalBillingReportStrategy.ts), [accountsReceivableAgingReportStrategy.ts](../../../apps/databi-server/reports/strategies/accountsReceivableAgingReportStrategy.ts) e [indicatorQueryService.ts](../../../apps/databi-server/services/indicatorQueryService.ts)) con el motor unificado y `baseCurrency`.
5. [x] **Frontend (visor y reportes):** en [useTableViewer.ts](../../../apps/databi-client/src/hooks/useTableViewer.ts), preservar el alias enviado por el Servidor (`Monto <baseCurrency>`), reutilizando `DataTable` para distinguir `null` (`-`) de `0` (`0`) y sin cálculo FX en cliente. En [reportColumnUtils.ts](../../../apps/databi-client/src/components/reports/reportColumnUtils.ts) y [ReportViewer.tsx](../../../apps/databi-client/src/components/reports/ReportViewer.tsx), mostrar `Monto <baseCurrency>` inmediatamente después de la métrica monetaria principal (`total`, `netSales`, `totalBalance`).
6. [ ] **Validación integral y cruzada:** pruebas unitarias e integración de Etapa 1 en verde ([validación](validacion.md#evidencia-etapa-1-implementación-local-2026-12-22)); pendiente validación en navegador autenticado con datos reales de QuickBooks y cierre de la matriz cruzada de todos los specs dependientes.

### Injerencia previa de Configuración avanzada (sigue pendiente de validación)

1. [ ] Comprobar que la moneda base empresarial y las declaraciones por conexión no modifican ni reinterpretan importes históricos por sí solas.
2. [ ] Para bases distintas de `CRC` sin respaldo (`sourceHomeCurrency !== baseCurrency`), verificar que no se inventen conversiones ni etiquetas; conservar el resultado `unsupported` / no disponible definido por el contrato.
3. [ ] Validar en conjunto con [Configuración avanzada](../2026-12-17-Configuracion-avanzada-empresa/plan.md), [Tipos de reportes](../2026-11-29-Tipos-de-reportes/plan.md) y [Plantillas y archivos](../2026-11-28-Plantillas-y-archivos/plan.md), sin alterar criterios propietarios.

## Riesgos y puntos abiertos para futuras etapas

- **Diferencia por redondeo en `SalesReceipt`:** la suma de `SalesReceiptLineItem.amountInBaseCurrency` (`Amount × ExchangeRate`) puede diferir en `±0,01–0,02` respecto de `SalesReceipt.TotalAmountInHomeCurrency` debido al redondeo interno de 6–7 decimales de QuickBooks.
- **Conexiones existentes sin `ExchangeRate` sincronizado:** devolverán `null` (`missing-data`) hasta agregar el campo a la configuración de la tabla resumen y resincronizar.
- **Precio unitario `Rate` en líneas:** evaluar en una etapa posterior si también requiere campo convertido.
- **Etapas 2+ (otras tablas):** extender el mismo motor a `ReceivePayment`, `Bill` / `BillLineItem` / `BillExpenseLine`, `PurchaseOrder` / `PurchaseOrderLineItem`, `SalesOrder` / `SalesOrderLineItem`, `Estimate` / `EstimateLineItem`, `Transaction` y saldos maestros.
- **Modo convertido individual en `Ventas por cliente`:** confirmar en [Tipos de reportes](../2026-11-29-Tipos-de-reportes/requerimientos.md) si cuando `consolidatedCustomer: false` debe ofrecerse también un modo convertido por cliente individual en `baseCurrency`.
