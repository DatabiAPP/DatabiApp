# Plan: Registros de actividad

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

**Plan** | [Requerimientos](requerimientos.md) | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Plan: Registros de actividad — Cliente

### Implementación

1. [x] Consumir el contrato de [SharedTypes](requerimientos.md) y limitar consultas a la empresa y permisos vigentes.
2. [x] Implementar el listado paginado con filtros, búsqueda global, caché y personalización usando [DataViewer](../../../apps/databi-client/src/components/tableViewer/DataViewer.tsx).
3. [x] Mostrar detalles autorizados precargados; solicitar solo las páginas siguientes de cambios masivos, registrar sin bloquear la apertura del detalle de Listados generales y reutilizar el protocolo de [Modales](../2026-12-01-Modales-y-dialogos/requerimientos.md).
4. [x] Localizar categorías y estados con [el catálogo español](../../../apps/databi-client/src/i18n/es.ts) y los [alias existentes](../../../apps/databi-client/src/i18n/sourceAliases.ts).
5. [x] Unificar el título sin tooltip, el subtítulo contextual y los valores del detalle con el icono específico del recurso, `SeccionTitleGroup`, `ActivityResourceLabel` y `ActivityChangeValue`; mostrar etiquetas disponibles en columnas dinámicas y representar toda carga `bulk` con `DataViewer`, incluidos los errores sin cambios aplicados.
6. [x] Completar el visor de carga para todos los campos rechazados en una fila y alinear la presentación de parámetros con cambios de empresa: icono de campo, valores sin negrita y sin título redundante.
7. [x] Reutilizar los catálogos localizados de selects por entidad y campo, alias de valores de fuente/tabla y etiquetas comunes para booleanos; conservar el valor original de texto libre o sin opción registrada.
8. [x] Añadir y ejecutar una prueba de presentación que comprueba la categoría avanzada y que `read_advanced_activity` por sí solo permite ver los detalles sensibles autorizados.
9. [x] Agrupar concesiones de matriz por recurso y por permisos agregados o retirados, usando el catálogo compartido y conservando roles y valores desconocidos sin modificar los registros históricos.
10. [x] Mostrar primero el autor en el subtítulo de los detalles con [ActivityResourceLabel](../../../apps/databi-client/src/components/logActivity/ActivityResourceLabel.tsx).
11. [ ] Completar la revisión autenticada de permisos, filtros, sesión y presentación responsive; consultar [Validación](validacion.md).
12. [x] Mostrar consultas con campos de detalle y un ojo; abrir la fila consultada bajo demanda, con carga, error y aviso de valores actuales.
13. [x] Ubicar el aviso de valores actuales en un tooltip accesible, reutilizar el estado de carga centrado y localizar opciones conocidas de reportes y filas.
14. [x] Separar el modal y su estado en [ActivityLogDetail](../../../apps/databi-client/src/components/logActivity/ActivityLogDetail.tsx), concentrar transformaciones en [activityRecordPresentation](../../../apps/databi-client/src/components/logActivity/activityRecordPresentation.ts) y compartir carga, cancelación y caché mediante [useScopedQuery](../../../apps/databi-client/src/hooks/useScopedQuery.ts) con la [página de Retención](<../../../apps/databi-client/src/app/(dashboard)/centro-de-ajustes/retencion-de-registros-de-actividad/page.tsx>). Verificar revocación durante carga, navegación cacheada, restauración y guardado con revisión.
15. [x] Eliminar los fallbacks `No disponible` y `Elemento` en listados/modales (`data_record`, `log`, `company_role`, `company_required_parameters` bajo `parameters` y fallback por sufijo de acción) y añadir prueba de contrato sobre todo `LOG_ACTION_CODES`.
16. [x] Localizar tablas, parámetros y expresiones lógicas desde SharedTypes en servidor y cliente; evitar prefijo duplicado cuando los cambios pertenecen a un solo parámetro; formatear `[]` como `-`; proyectar actualizaciones multi-fila de `virtual_parameter_value` como `bulk: true` (`DataViewer` ajustado al ancho, sin íconos redundantes) con resolución en lote de `Recurso` en listado, detalle y páginas siguientes (`getLogChanges`).
17. [x] **[Media — Homogeneización de controles y carga UI]** Reemplazados los `<label>` planos (`19px`) por `<Label>` compartido (`leading-none`, `14px`) en [Registros de actividad](<../../../apps/databi-client/src/app/(dashboard)/registros-de-actividad/page.tsx>) con `gap-1.5` y aplicado `.databi-reveal` al pasar de carga/skeleton a filas reales vía [DataTable](../../../apps/databi-client/src/components/tableViewer/DataTable.tsx). *(Pendiente aparte en [Retención de registros de actividad](<../../../apps/databi-client/src/app/(dashboard)/centro-de-ajustes/retencion-de-registros-de-actividad/page.tsx>): `Card` de ancho completo `p-4 gap-4`, `<SubseccionTitleGroup>` + `<Separator />`, `<Input>`/`<Label>`, `DismissibleNotice` y `ActionButton` alineado a la derecha.)*
18. [ ] **[Media — `DatePicker` shadcn y altura adaptativa de `ActivityLogDetail`]** Migrar `Fecha inicial` y `Fecha final` en [registros-de-actividad/page.tsx](<../../../apps/databi-client/src/app/(dashboard)/registros-de-actividad/page.tsx>) de `<input type="date">` nativo al `DatePicker` compartido de shadcn (`Popover` + `Calendar`, `h-9`), y cambiar [ActivityLogDetail](../../../apps/databi-client/src/components/logActivity/ActivityLogDetail.tsx) a `max-h-[90vh] h-auto` en eventos puntuales cortos (manteniendo `h-[90vh]` solo cuando renderiza `DataViewer` `bulk`). Conservar su flujo de carga continuo como referencia canónica para Listados generales y Reportes.
19. [x] **[Alta — Estilo de categorías/listas en mutaciones (`ActivityChangeValue`) y flechas `↑`/`↓`]** Extraído `TagValueList` + `SortDirectionValue` (`<Badge variant="secondary" className="font-normal">` + `(i) +N` + `ArrowUp`/`ArrowDown`) y `ConfigurationSummaryGrid`, aplicados en [ActivityLogDetail](../../../apps/databi-client/src/components/logActivity/ActivityLogDetail.tsx), [ActivityChangeValue](../../../apps/databi-client/src/components/logActivity/ActivityChangeValue.tsx) y reportes/plantillas.
20. [x] **[Alta — Localización general desacoplada en 3 capas]** Exportado `AUDITABLE_REPORT_FILTER_KEYS` / `AuditableReportFilterKey` en [loggers.ts](../../../packages/sharedtypes/src/loggers.ts), tipado `activityRecords.fieldLabels` en [es.ts](../../../apps/databi-client/src/i18n/es.ts) con `satisfies Record<AuditableReportFilterKey, string> & Record<string, string>`, enrutado `field === 'filters'` de reportes en [ActivityLogDetail](../../../apps/databi-client/src/components/logActivity/ActivityLogDetail.tsx) por el presentador compartido `buildReportConfigurationSummary` ([reportCatalogUtils.ts](../../../apps/databi-client/src/components/reports/reportCatalogUtils.ts)) y añadida prueba de contrato en [logsPage.test.cjs](../../../apps/databi-client/tests/logsPage.test.cjs).

## Backend (BE) — Plan: Registros de actividad — Servidor

### Implementación

1. [x] Guardar eventos, detalles, política de retención y vistas previas en la colección logs de cada Compañía, según [Requerimientos](requerimientos.md#persistencia-y-transacciones).
2. [x] Conectar los productores implementados según [Inventario](requerimientos.md#productores-y-cobertura) y aplicar la garantía transaccional definida en [Requerimientos](requerimientos.md).
3. [x] Aplicar permisos, redacción y proyección de referencias en [Datos, permisos y redacción](requerimientos.md#datos-permisos-y-redacción).
4. [x] Añadir [filtros paginados y detalles autorizados](requerimientos.md#consulta-y-respuesta); agrupar cambios aplicados y rechazados de cargas Excel por una referencia interna segura de fila.
5. [x] Incorporar `log:read_advanced_activity` para consultas y exportaciones de reportes, previsualizaciones/descargas de archivos guardados y apertura explícita de detalles de filas; cifrar valores sensibles antes de persistirlos.
6. [x] Cubrir proyección autorizada, cifrado de filtros y etiquetas, exclusión de secretos y ausencia de IDs crudos de fila mediante pruebas focalizadas de [Validación](validacion.md).
7. [x] Reconstruir bajo demanda la fila consultada desde su referencia cifrada, controlar empresa, permiso y retención, y retirar la referencia cuando venza.
8. [ ] Completar las pruebas pendientes de resultados `changed`/`rejected`, fallos y reintentos; medir consultas y latencia según [Validación](validacion.md).
9. [x] Ajustar la apertura de fila para que no persista la etiqueta histórica extraída de sus datos; verificado según [Validación](validacion.md).

## SharedTypes (contrato público) ? Plan: Registros de actividad — SharedTypes

### Implementación

1. [x] Definir categorías y acciones en [src/loggers.ts](../../../packages/sharedtypes/src/loggers.ts) y [src/authorization.ts](../../../packages/sharedtypes/src/authorization.ts), sin tipos de persistencia.
2. [x] Mantener los [DTO de lista, detalle, filtros, retención y restauración](requerimientos.md) compatibles y con los datos sensibles opcionales según permisos.
3. [x] Incorporar detalles precargados y `LogChange.outcome` por campo (`changed`/`rejected`) en el [contrato fuente](../../../packages/sharedtypes/src/loggers.ts), conservando la forma individual existente.
4. [ ] Publicar el candidato fijado por Cliente y Servidor y validar una instalación limpia en ambos consumidores. La publicación y adopción se registran en [Validación](validacion.md).
5. [x] Compartir el vocabulario localizado de autorización para la matriz y los detalles de actividad.
6. [x] Exportar la categoría avanzada, su permiso y acciones de auditoría para los productores del Servidor y la presentación del Cliente.
7. [x] Exportar `LogViewedRow` para los campos actuales reconstruidos sin exponer la clave de la fila.
