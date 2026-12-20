# Plan: Plantillas y exportación

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación vigente

1. El [hook de plantillas](../../src/hooks/useReportTemplates.ts) gestiona la lista y las operaciones sobre recetas.
2. El [visor de reportes](../../src/components/reports/ReportViewer.tsx) aplica la configuración y prepara el resultado activo.
3. Las [acciones de exportación](../../src/components/reports/ReportExportActions.tsx) ofrecen Excel, PDF e impresión; la [lista de archivos](../../src/components/reports/ReportFilesList.tsx) presenta resultados guardados por separado.
4. [x] Separar en los requisitos la preparación interactiva/exportación de las reglas de tipos, el cálculo del servidor y la conversión monetaria.
