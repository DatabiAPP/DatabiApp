# Plan: Plantillas, archivos y exportaciones

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

**Plan** | [Requerimientos](requerimientos.md) | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Plan: Plantillas y exportación

### Implementación vigente

1. El [hook de plantillas](../../../apps/databi-client/src/hooks/useReportTemplates.ts) gestiona la lista y las operaciones sobre recetas.
2. El [visor de reportes](../../../apps/databi-client/src/components/reports/ReportViewer.tsx) aplica la configuración y prepara el resultado activo.
3. Las [acciones de exportación](../../../apps/databi-client/src/components/reports/ReportExportActions.tsx) ofrecen Excel, PDF e impresión; la [lista de archivos](../../../apps/databi-client/src/components/reports/ReportFilesList.tsx) presenta resultados guardados por separado.
4. [x] Separar en los requisitos la preparación interactiva/exportación de las reglas de tipos, el cálculo del servidor y la conversión monetaria.
5. [x] **[Alta — Unificar resumen de configuración, diseño gemelo y visor PDF]** Adoptados `ConfigurationSummaryGrid` + `TagValueList` (`SortDirectionValue` `↑`/`↓`) con evaluación perezosa en [ReportTemplatesList](../../../apps/databi-client/src/components/reports/ReportTemplatesList.tsx), [ReportFilesList](../../../apps/databi-client/src/components/reports/ReportFilesList.tsx) y [ReportTemplateDialog](../../../apps/databi-client/src/components/reports/ReportTemplateDialog.tsx); unificado el diseño gemelo sin paginación (avatar seleccionable 3A, `SelectionBulkBar` fija sobre el scroll, `SelectionActionButtons`, menú móvil `⋮` y tooltips solo por overflow) y migrada la vista previa PDF a `pdfjs-dist` en [ReportFilePreviewDialog](../../../apps/databi-client/src/components/reports/ReportFilePreviewDialog.tsx).
6. [ ] **[Alta — Caché compartido de catálogos de reportes y plantillas]** Cachear `fetchReports` por `(companyId, sourceId)` y las plantillas por `companyId` en Redux/store compartido (invalidando al crear/borrar) para eliminar latencia y parpadeos al cambiar selects de fuente/reporte o abrir plantillas.

## Backend (BE) — Plan: Plantillas y archivos de reporte

### Implementación vigente

1. Las [rutas](../../../apps/databi-server/routes/reportTemplateRoutes.ts) separan plantillas y archivos y exigen permisos según la acción.
2. El [servicio](../../../apps/databi-server/services/reportTemplateService.ts) guarda configuración, genera resultados y persiste archivos en Vercel Blob.
3. El [registro de estrategias](../../../apps/databi-server/reports/snapshotRegistry.ts) resuelve el formato del archivo; descargar vuelve a comprobar acceso y disponibilidad.
4. [x] Separar en los requisitos el ciclo de plantillas/archivos de las reglas de tipos, el cálculo y la presentación interactiva.
