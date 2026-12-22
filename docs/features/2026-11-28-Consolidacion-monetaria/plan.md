# Plan: Consolidación monetaria

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

**Plan** | [Requerimientos](requerimientos.md) | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Backend (BE) — Plan: Consolidación en moneda base

### Implementación vigente

1. La [valoración de QuickBooks Desktop](../../../apps/databi-server/reports/origins/quickbooksDesktop/homeCurrency.ts) calcula montos en moneda base y representa los datos de conversión faltantes.
2. Los [helpers de agregación](../../../apps/databi-server/reports/homeCurrency.ts) proyectan valores y combinan los resultados por grupos.
3. Las [estrategias de origen](../../../apps/databi-server/reports/origins/quickbooksDesktop/reportProvider.ts) utilizan el contrato de reportes para suministrar columnas y valores.
4. [x] Mantener en este paquete la valoración y los datos parciales; delegar los documentos incluidos y el significado del reporte a Tipos de reportes y el formato a Plantillas.

### Injerencia aprobada, pendiente de validación

1. [ ] Comprobar que la moneda base empresarial y las declaraciones por conexión no modifican ni reinterpretan importes históricos por sí solas.
2. [ ] Para bases distintas de CRC o valoraciones sin respaldo, verificar que no se inventen conversiones ni etiquetas; conservar el resultado incompleto/no disponible definido por el reporte.
3. [ ] Validar en conjunto con [Configuración avanzada](../2026-12-17-Configuracion-avanzada-empresa/plan.md), Tipos de reportes y presentación/exportación, sin alterar criterios propietarios.
