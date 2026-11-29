# Plan: Consolidación en moneda base

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación vigente

1. La [valoración de QuickBooks Desktop](../../reports/origins/quickbooksDesktop/homeCurrency.ts) calcula montos en moneda base y representa los datos de conversión faltantes.
2. Los [helpers de agregación](../../reports/homeCurrency.ts) proyectan valores y combinan los resultados por grupos.
3. Las [estrategias de origen](../../reports/origins/quickbooksDesktop/reportProvider.ts) utilizan el contrato de reportes para suministrar columnas y valores.
