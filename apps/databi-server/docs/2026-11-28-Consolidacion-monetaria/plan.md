# Plan: Consolidación en moneda base

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación vigente

1. La [valoración de QuickBooks Desktop](../../reports/origins/quickbooksDesktop/homeCurrency.ts) calcula montos en moneda base y representa los datos de conversión faltantes.
2. Los [helpers de agregación](../../reports/homeCurrency.ts) proyectan valores y combinan los resultados por grupos.
3. Las [estrategias de origen](../../reports/origins/quickbooksDesktop/reportProvider.ts) utilizan el contrato de reportes para suministrar columnas y valores.
4. [x] Mantener en este paquete la valoración y los datos parciales; delegar los documentos incluidos y el significado del reporte a Tipos de reportes y el formato a Plantillas.

## Injerencia aprobada, pendiente de validación

1. [ ] Comprobar que la moneda base empresarial y las declaraciones por conexión no modifican ni reinterpretan importes históricos por sí solas.
2. [ ] Para bases distintas de CRC o valoraciones sin respaldo, verificar que no se inventen conversiones ni etiquetas; conservar el resultado incompleto/no disponible definido por el reporte.
3. [ ] Validar en conjunto con [Configuración avanzada](../2026-12-17-Configuracion-avanzada-empresa/plan.md), Tipos de reportes y presentación/exportación, sin alterar criterios propietarios.
