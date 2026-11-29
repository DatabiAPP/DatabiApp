# Requerimientos: Clientes y artículos de QuickBooks Desktop

[plan](plan.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Alcance, decisiones y contexto

### Inventario vigente

| Área | Origen | Representación en DATABI |
| --- | --- | --- |
| Clientes | `Customer` | Filas de `Customer`; `Id` identifica la fila. La configuración de parámetros virtuales se guarda por fuente y tabla y sus valores residen en las filas. |
| Artículos | `ItemInventory`, `ItemInventoryAssembly`, `ItemNonInventory`, `ItemService`, `ItemOtherCharge` e `ItemGroup` | Filas normalizadas en `Items`. `ItemInventory` es un subtipo de origen, no el catálogo completo de artículos. |

- Los campos físicos sincronizados, la configuración `VirtualParam` y los valores por fila son capas distintas. El flujo documentado no devuelve ediciones de parámetros a QuickBooks.
- Los tipos, alias, visibilidad y reglas sugeridas se consultan en el [contrato de SharedTypes](../../../DATABI-SharedTypes/docs/2026-11-28-Contratos-de-QuickBooks/requerimientos.md). Los defaults estáticos no garantizan los parámetros configurados en una empresa ni sus valores reales.
- `consolidatedCustomer` es un parámetro de texto de `Customer`; el [proveedor de reportes](../../reports/origins/quickbooksDesktop/reportProvider.ts) lo incluye cuando corresponde. No es el identificador de origen del cliente ni una entidad de grupos independiente.
- El [visor del Cliente](../../../Cliente/databi-app/docs/2026-11-28-Visor-y-parametros/requerimientos.md) define cómo se consultan tablas y se editan parámetros. La [sincronización de artículos](../../externalDbHelpers/quickBooksDesktopItemImports.ts) no cambia tipos de parámetros ni corrige valores históricos como parte de este alcance.

Para cambios en la integración, aplica el [patrón de adaptadores del servidor](../../CONTRIBUTING.md#7-patrón-strategy-para-handlers).

Trazabilidad: [ERS V1 §3.5–3.7](<../../../../Documentación/ERS - Databi V1.pdf>) y [SAD V1](<../../../../Documentación/SAD - databi V1.pdf>). El inventario técnico T00 es un antecedente: sus propuestas de reclasificación no describen la implementación vigente.
