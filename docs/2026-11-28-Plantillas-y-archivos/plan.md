# Plan: Plantillas y archivos de reporte

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación vigente

1. Las [rutas](../../routes/reportTemplateRoutes.ts) separan plantillas y archivos y exigen permisos según la acción.
2. El [servicio](../../services/reportTemplateService.ts) guarda configuración, genera resultados y persiste archivos en Vercel Blob.
3. El [registro de estrategias](../../reports/snapshotRegistry.ts) resuelve el formato del archivo; descargar vuelve a comprobar acceso y disponibilidad.
4. [x] Separar en los requisitos el ciclo de plantillas/archivos de las reglas de tipos, el cálculo y la presentación interactiva.
