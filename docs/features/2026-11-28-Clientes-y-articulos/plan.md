# Plan: Clientes, artículos y contratos de QuickBooks

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

**Plan** | [Requerimientos](requerimientos.md) | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Backend (BE) — Plan: Clientes y artículos de QuickBooks Desktop

### Implementación vigente

1. El [registro de orígenes](../../../apps/databi-server/externalDbHelpers/originStrategyHandlers.ts) selecciona el adaptador de QuickBooks Desktop para la fuente.
2. El [adaptador](../../../apps/databi-server/externalDbHelpers/quickBooksDesktopHandler.ts) lee las tablas del origen. Para `Items`, el [importador](../../../apps/databi-server/externalDbHelpers/quickBooksDesktopItemImports.ts) normaliza los seis subtipos al esquema común sin consultar una tabla nativa llamada `Items`.
3. La [sincronización](../../../apps/databi-server/services/externalDbService.ts) usa la ruta de importación de `Items` y conserva los valores de parámetros editados al actualizar una identidad existente, como verifica la [prueba de importación](../../../apps/databi-server/tests/itemsImport.test.ts).
4. El [servicio de parámetros](../../../apps/databi-server/services/virtualParamService.ts) gestiona la configuración por fuente y tabla. Los valores se consultan en las filas de la empresa, no en el [modelo de configuración](../../../apps/databi-server/models/virtualParamModel.ts).
5. El [proveedor de reportes](../../../apps/databi-server/reports/origins/quickbooksDesktop/reportProvider.ts) publica los reportes habilitados por las tablas de la fuente. En facturas, la [resolución de cliente consolidado](../../../apps/databi-server/reports/reportModelUtils.ts) busca primero por ID y luego por nombre; si no encuentra coincidencia, devuelve `null`.

## SharedTypes (contrato público) ? Plan: Contratos de QuickBooks Desktop

### Implementación vigente

1. El [catálogo](../../../packages/sharedtypes/src/defaultTablesByExternalDb.ts) declara tablas, alias, campos y sugerencias de parámetros por origen.
2. El mismo catálogo expone campos no seleccionables, subtipos de artículo y el esquema normalizado de `Items`.
3. La [entrada pública](../../../packages/sharedtypes/src/index.ts) exporta los tipos y catálogos junto con contratos de resultados de reportes.
4. [x] Compartir la marca opcional de visibilidad inicial y las etiquetas del listado de artículos en [reportes](../../../packages/sharedtypes/src/reportApiExtensions.ts).
5. [x] Mantener en el mismo vocabulario los nuevos encabezados de No Ventas y Facturación-Pagos.
6. [x] Añadir `ReceivePayment` al [catálogo](../../../packages/sharedtypes/src/defaultTablesByExternalDb.ts) y sus [alias](../../../packages/sharedtypes/src/tableAliases.ts), con los campos mínimos requeridos por Facturación-Pagos.
7. [x] Publicar metadatos, `formatBaseCurrencyAmountLabel` (`Monto <baseCurrency>`, p. ej., `Monto CRC`) y alias compatibles hacia atrás para el campo calculado de solo lectura `amountInBaseCurrency` en las 6 tablas de ventas de Etapa 1 (`Invoice`, `InvoiceLineItem`, `CreditMemo`, `CreditMemoLineItem`, `SalesReceipt`, `SalesReceiptLineItem`), en coordinación con [Consolidación monetaria](../2026-11-28-Consolidacion-monetaria/plan.md).
