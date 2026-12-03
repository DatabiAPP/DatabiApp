# Plan: Registros de actividad — Cliente

[Plan](plan.md) · [Requerimientos](requerimientos.md) · [Validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación

1. [x] Consumir el contrato de [SharedTypes](../../../../DATABI-SharedTypes/docs/2026-11-29-Loggers/requerimientos.md) y limitar consultas a la empresa y permisos vigentes.
2. [x] Implementar el listado paginado con filtros, búsqueda global, caché y personalización usando [DataViewer](../../src/components/tableViewer/DataViewer.tsx).
3. [x] Mostrar detalles autorizados precargados; solicitar solo las páginas siguientes de cambios masivos y reutilizar el protocolo de [Modales](../2026-12-01-Modales-y-dialogos/requerimientos.md).
4. [x] Localizar categorías y estados con [el catálogo español](../../src/i18n/es.ts) y los [alias existentes](../../src/i18n/sourceAliases.ts).
5. [x] Unificar el título sin tooltip, el subtítulo contextual y los valores del detalle con el icono específico del recurso, `SeccionTitleGroup`, `ActivityResourceLabel` y `ActivityChangeValue`; mostrar etiquetas disponibles en columnas dinámicas y representar toda carga `bulk` con `DataViewer`, incluidos los errores sin cambios aplicados.
6. [x] Completar el visor de carga para todos los campos rechazados en una fila y alinear la presentación de parámetros con cambios de empresa: icono de campo, valores sin negrita y sin título redundante.
7. [x] Reutilizar los catálogos localizados de selects por entidad y campo, alias de valores de fuente/tabla y etiquetas comunes para booleanos; conservar el valor original de texto libre o sin opción registrada.
8. [ ] Completar pruebas focalizadas y revisión autenticada de permisos, filtros, sesión y presentación responsive. Consultar [Validación](validacion.md).
9. [x] Agrupar concesiones de matriz por recurso y por permisos agregados o retirados, usando el catálogo compartido y conservando roles y valores desconocidos sin modificar los registros históricos.
10. [x] Mostrar primero el autor en el subtítulo de los detalles con [ActivityResourceLabel](../../src/components/logActivity/ActivityResourceLabel.tsx).
