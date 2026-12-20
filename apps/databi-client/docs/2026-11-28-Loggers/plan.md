# Plan: Registros de actividad — Cliente

[Plan](plan.md) · [Requerimientos](requerimientos.md) · [Validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación

1. [x] Consumir el contrato de [SharedTypes](../../../../DATABI-SharedTypes/docs/2026-11-29-Loggers/requerimientos.md) y limitar consultas a la empresa y permisos vigentes.
2. [x] Implementar el listado paginado con filtros, búsqueda global, caché y personalización usando [DataViewer](../../src/components/tableViewer/DataViewer.tsx).
3. [x] Mostrar detalles autorizados precargados; solicitar solo las páginas siguientes de cambios masivos, registrar sin bloquear la apertura del detalle de Listados generales y reutilizar el protocolo de [Modales](../2026-12-01-Modales-y-dialogos/requerimientos.md).
4. [x] Localizar categorías y estados con [el catálogo español](../../src/i18n/es.ts) y los [alias existentes](../../src/i18n/sourceAliases.ts).
5. [x] Unificar el título sin tooltip, el subtítulo contextual y los valores del detalle con el icono específico del recurso, `SeccionTitleGroup`, `ActivityResourceLabel` y `ActivityChangeValue`; mostrar etiquetas disponibles en columnas dinámicas y representar toda carga `bulk` con `DataViewer`, incluidos los errores sin cambios aplicados.
6. [x] Completar el visor de carga para todos los campos rechazados en una fila y alinear la presentación de parámetros con cambios de empresa: icono de campo, valores sin negrita y sin título redundante.
7. [x] Reutilizar los catálogos localizados de selects por entidad y campo, alias de valores de fuente/tabla y etiquetas comunes para booleanos; conservar el valor original de texto libre o sin opción registrada.
8. [x] Añadir y ejecutar una prueba de presentación que comprueba la categoría avanzada y que `read_advanced_activity` por sí solo permite ver los detalles sensibles autorizados.
9. [x] Agrupar concesiones de matriz por recurso y por permisos agregados o retirados, usando el catálogo compartido y conservando roles y valores desconocidos sin modificar los registros históricos.
10. [x] Mostrar primero el autor en el subtítulo de los detalles con [ActivityResourceLabel](../../src/components/logActivity/ActivityResourceLabel.tsx).
11. [ ] Completar la revisión autenticada de permisos, filtros, sesión y presentación responsive; consultar [Validación](validacion.md).
12. [x] Mostrar consultas con campos de detalle y un ojo; abrir la fila consultada bajo demanda, con carga, error y aviso de valores actuales.
13. [x] Ubicar el aviso de valores actuales en un tooltip accesible, reutilizar el estado de carga centrado y localizar opciones conocidas de reportes y filas.
14. [x] Separar el modal y su estado en [ActivityLogDetail](../../src/components/logActivity/ActivityLogDetail.tsx), concentrar transformaciones en [activityRecordPresentation](../../src/components/logActivity/activityRecordPresentation.ts) y compartir carga, cancelación y caché mediante [useScopedQuery](../../src/hooks/useScopedQuery.ts) con la [página de Retención](<../../src/app/(dashboard)/centro-de-ajustes/retencion-de-registros-de-actividad/page.tsx>). Verificar revocación durante carga, navegación cacheada, restauración y guardado con revisión.
