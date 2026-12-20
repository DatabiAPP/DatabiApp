# Requerimientos: Contratos de QuickBooks Desktop

[plan](plan.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Alcance, decisiones y contexto

- El catálogo diferencia los campos del origen de los no seleccionables y de los parámetros virtuales sugeridos. `Items` exige `Id`, `Name` e `ItemType`; las variantes de origen se mapean al esquema común.
- El [catálogo](../../src/defaultTablesByExternalDb.ts) es el inventario de campos físicos, tipos, visibilidad y sugerencias para `Customer` e `Items`; los [alias](../../src/tableAliases.ts) dan las etiquetas. Para no duplicar el catálogo con una tabla estática, consultar la entrada `Customer`, `itemsTableSchema` y `quickBooksDesktopItemImports`.
- El catálogo publica `ReceivePayment` para la sincronización e importación de pagos recibidos. Incluye fecha, cliente por ID/nombre, monto, moneda, tipo de cambio y monto en moneda local. Es el contrato que permite a [Facturación-Pagos](../../../Servidor/docs/2026-11-28-Reportes/requerimientos.md#no-ventas-y-facturación-pagos) obtener pagos del periodo.
- El [esquema de información general](../../src/generalInfoSchema.ts) excluye `contact` y `observations` de los parámetros reportables. Los defaults de `Items` mantienen `publicPrice` y `totalQuantity` como reglas calculadas (`SalesPrice * (1 + clientMargin / 100)` y `QuantityOnHand + QuantityOnOrder`), no como categorías editables.
- El [contrato de reportes](../../src/reportApiExtensions.ts) permite indicar columnas visibles inicialmente mediante `defaultVisible`; la ausencia de esa marca conserva compatibilidad con catálogos anteriores. El Servidor define las columnas iniciales de cada reporte y el Cliente respeta las preferencias guardadas.
- `Customer` sugiere `contactEmail` (**Correo Electrónico**) como parámetro de texto, separado del campo `Email` de facturación electrónica. El [contrato de formato de correo](../../src/emailFormat.ts) indica qué parámetros exigen ese formato y comparte la validación entre Cliente y Servidor. Los alias de `Customer` provienen del paquete base; este paquete solo agrega el de `contactEmail`.
- Las relaciones por ID son lógicas, no claves foráneas impuestas por MongoDB. La importación y la persistencia pertenecen al [servidor](../../../Servidor/docs/2026-11-28-Clientes-y-articulos/requerimientos.md).
- La [guía de relaciones para clientes](../../../Servidor/referencias/QUICKBOOKS_RELACIONES_CLIENTE.docx) es contexto de negocio; el [catálogo en código](../../src/defaultTablesByExternalDb.ts) es la referencia técnica.

Trazabilidad: ERS §3.5–3.7; SAD §5.2 y §8.

El [vocabulario de reportes](../../src/reportApiExtensions.ts) incluye los montos y cantidades de última actividad de No Ventas y los encabezados Monto facturado, Monto pagado y Tasa pagos. Sus cálculos y capacidades pertenecen al [Servidor](../../../Servidor/docs/2026-11-28-Reportes/requerimientos.md).
