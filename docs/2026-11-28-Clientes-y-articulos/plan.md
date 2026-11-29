# Plan: Clientes y artículos de QuickBooks Desktop

[requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación vigente

1. El [registro de orígenes](../../externalDbHelpers/originStrategyHandlers.ts) selecciona el adaptador de QuickBooks Desktop para la fuente.
2. El [adaptador](../../externalDbHelpers/quickBooksDesktopHandler.ts) lee las tablas del origen. Para `Items`, el [importador](../../externalDbHelpers/quickBooksDesktopItemImports.ts) normaliza los seis subtipos al esquema común sin consultar una tabla nativa llamada `Items`.
3. La [sincronización](../../services/externalDbService.ts) usa la ruta de importación de `Items` y conserva los valores de parámetros editados al actualizar una identidad existente, como verifica la [prueba de importación](../../tests/itemsImport.test.ts).
4. El [servicio de parámetros](../../services/virtualParamService.ts) gestiona la configuración por fuente y tabla. Los valores se consultan en las filas de la empresa, no en el [modelo de configuración](../../models/virtualParamModel.ts).
5. El [proveedor de reportes](../../reports/origins/quickbooksDesktop/reportProvider.ts) publica los reportes habilitados por las tablas de la fuente. En facturas, la [resolución de cliente consolidado](../../reports/reportModelUtils.ts) busca primero por ID y luego por nombre; si no encuentra coincidencia, devuelve `null`.
