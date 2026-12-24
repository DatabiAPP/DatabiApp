# Requerimientos: Clientes, artículos y contratos de QuickBooks

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | **Requerimientos** | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Backend (BE) — Requerimientos: Clientes y artículos de QuickBooks Desktop

### Alcance, decisiones y contexto

#### Inventario vigente

| Área | Origen | Representación en DATABI |
| --- | --- | --- |
| Clientes | `Customer` | Filas de `Customer`; `Id` identifica la fila. La configuración de parámetros virtuales se guarda por fuente y tabla y sus valores residen en las filas. |
| Artículos | `ItemInventory`, `ItemInventoryAssembly`, `ItemNonInventory`, `ItemService`, `ItemOtherCharge` e `ItemGroup` | Filas normalizadas en `Items`. `ItemInventory` es un subtipo de origen, no el catálogo completo de artículos. |

- Los campos físicos sincronizados, la configuración `VirtualParam` y los valores por fila son capas distintas. El flujo documentado no devuelve ediciones de parámetros a QuickBooks.
- Los tipos, alias, visibilidad y reglas sugeridas se consultan en el contrato de SharedTypes. Los defaults estáticos no garantizan los parámetros configurados en una empresa ni sus valores reales.
- `consolidatedCustomer` es un parámetro de texto de `Customer`; el [proveedor de reportes](../../../apps/databi-server/reports/origins/quickbooksDesktop/reportProvider.ts) lo incluye cuando corresponde. No es el identificador de origen del cliente ni una entidad de grupos independiente.
- `contactEmail` (**Correo Electrónico**) es el correo de contacto de `Customer` para el futuro envío de reportes o estados de cuenta. Es distinto de `Email` (**Correo Facturación**), el campo de facturación electrónica sincronizado desde QuickBooks, y de `personalEmail` (**Correo de Empresa**). El detalle del registro lo muestra en **Ubicación y contacto**. El Servidor valida su formato y quita espacios externos al guardarlo manualmente y al importarlo por Excel; un valor vacío lo borra. Si una fuente existente no tiene su `VirtualParam`, se crea al consultar los parámetros de `Customer`, igual que `consolidatedCustomer`.
- El [visor del Cliente](../2026-11-29-Parametros-obligatorios-por-empresa/requerimientos.md) define cómo se consultan tablas y se editan parámetros. La [sincronización de artículos](../../../apps/databi-server/externalDbHelpers/quickBooksDesktopItemImports.ts) no cambia tipos de parámetros ni corrige valores históricos como parte de este alcance.

Para cambios en la integración, aplica el [patrón de adaptadores del servidor](../../../apps/databi-server/CONTRIBUTING.md#7-patrón-strategy-para-handlers).

Trazabilidad: [ERS V1 §3.5–3.7](<../../../../Documentación/ERS - Databi V1.pdf>) y [SAD V1](<../../../../Documentación/SAD - databi V1.pdf>). El inventario técnico T00 es un antecedente: sus propuestas de reclasificación no describen la implementación vigente.

## SharedTypes (contrato público) ? Requerimientos: Contratos de QuickBooks Desktop

### Alcance, decisiones y contexto

- El catálogo diferencia los campos del origen de los no seleccionables y de los parámetros virtuales sugeridos. `Items` exige `Id`, `Name` e `ItemType`; las variantes de origen se mapean al esquema común.
- El [catálogo](../../../packages/sharedtypes/src/defaultTablesByExternalDb.ts) es el inventario de campos físicos, tipos, visibilidad y sugerencias para `Customer` e `Items`; los [alias](../../../packages/sharedtypes/src/tableAliases.ts) dan las etiquetas. Para no duplicar el catálogo con una tabla estática, consultar la entrada `Customer`, `itemsTableSchema` y `quickBooksDesktopItemImports`.
- El catálogo publica `ReceivePayment` para la sincronización e importación de pagos recibidos. Incluye fecha, cliente por ID/nombre, monto, moneda, tipo de cambio y monto en moneda local. Es el contrato que permite a [Facturación-Pagos](../2026-11-28-Reportes/requerimientos.md#no-ventas-y-facturación-pagos) obtener pagos del periodo.
- El [esquema de información general](../../../packages/sharedtypes/src/generalInfoSchema.ts) excluye `contact` y `observations` de los parámetros reportables. Los defaults de `Items` mantienen `publicPrice` y `totalQuantity` como reglas calculadas (`SalesPrice * (1 + clientMargin / 100)` y `QuantityOnHand + QuantityOnOrder`), no como categorías editables.
- El [contrato de reportes](../../../packages/sharedtypes/src/reportApiExtensions.ts) permite indicar columnas visibles inicialmente mediante `defaultVisible`; la ausencia de esa marca conserva compatibilidad con catálogos anteriores. El Servidor define las columnas iniciales de cada reporte y el Cliente respeta las preferencias guardadas.
- `Customer` sugiere `contactEmail` (**Correo Electrónico**) como parámetro de texto, separado del campo `Email` de facturación electrónica. El [contrato de formato de correo](../../../packages/sharedtypes/src/emailFormat.ts) indica qué parámetros exigen ese formato y comparte la validación entre Cliente y Servidor. Los alias de `Customer` provienen del paquete base; este paquete solo agrega el de `contactEmail`.
- Las relaciones por ID son lógicas, no claves foráneas impuestas por MongoDB. La importación y la persistencia pertenecen al servidor.
- Para Etapa 1 de [Consolidación monetaria](../2026-11-28-Consolidacion-monetaria/requerimientos.md), las relaciones de ventas detalle → resumen son `InvoiceLineItem.InvoiceId → Invoice.Id`, `CreditMemoLineItem.CreditMemoId → CreditMemo.Id` y `SalesReceiptLineItem.SalesReceiptId → SalesReceipt.Id`. En `quickBooksDesktopNonSelectableFields`, `Invoice.TotalAmount` y `CreditMemo.TotalAmountInHomeCurrency` figuran como no seleccionables en Skyvia, mientras que `SalesReceipt` expone tanto `TotalAmountInHomeCurrency` como `ExchangeRate`. El campo calculado de solo lectura `amountInBaseCurrency` (**Monto `<baseCurrency>`**, p. ej., **Monto CRC**, mediante `formatBaseCurrencyAmountLabel`) se expone únicamente como metadato/alias de lectura para estas 6 tablas, sin ser un `VirtualParam` editable ni alterar los campos físicos sincronizados.
- La [guía de relaciones para clientes](../../../apps/databi-server/referencias/QUICKBOOKS_RELACIONES_CLIENTE.docx) es contexto de negocio; el [catálogo en código](../../../packages/sharedtypes/src/defaultTablesByExternalDb.ts) es la referencia técnica.

Trazabilidad: ERS §3.5–3.7; SAD §5.2 y §8.

El [vocabulario de reportes](../../../packages/sharedtypes/src/reportApiExtensions.ts) incluye los montos y cantidades de última actividad de No Ventas y los encabezados Monto facturado, Monto pagado y Tasa pagos. Sus cálculos y capacidades pertenecen al [Servidor](../2026-11-28-Reportes/requerimientos.md).
