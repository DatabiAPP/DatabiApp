# Requerimientos: Registros de actividad — SharedTypes

[Plan](plan.md) · [Requerimientos](requerimientos.md) · [Validación](validacion.md) · [Constitución](../../constitución.md)

## Alcance

SharedTypes define los DTO JSON y las claves de acciones compartidas por [Servidor](../../../Servidor/docs/2026-11-28-Loggers/requerimientos.md) y [Cliente](../../../Cliente/databi-app/docs/2026-11-28-Loggers/requerimientos.md). La persistencia, la autorización en ejecución y la presentación pertenecen a esas capas.

## Categorías y acciones

Las categorías públicas son Parámetro, Fuente de datos, Empresa, Usuario, Rol, Reporte, Datos, Actividad y Retención. La categoría técnica `advanced_activity` se presenta como Actividad, usa el permiso `read_advanced_activity` e identifica consultas/exportaciones de reportes, previsualizaciones/descargas de archivos y aperturas de detalles de filas. Rol reúne cambios de roles y concesiones; los cambios sobre una cuenta y sus asignaciones pertenecen a Usuario. Plantilla se presenta en Cliente con identidad propia, pero usa la categoría autorizada Reporte. La lista vigente de acciones y permisos está en [src/loggers.ts](../../src/loggers.ts) y [src/authorization.ts](../../src/authorization.ts).

El catálogo español de recursos y acciones de autorización, junto con etiquetas para roles iniciales, se exporta desde [authorizationTexts](../../src/authorizationTexts.ts). La matriz y el detalle de sus cambios lo comparten; las claves de concesión almacenadas y los DTO no cambian.

La actividad de cuenta puede atribuirse a la Compañía de la cuenta según las reglas del Servidor. El contrato de política de autorización y sus revisiones incluye companyId. El actor Sistema representa operaciones automáticas. La retención se presenta como Retención y usa el recurso Política de retención.

## DTO públicos

- **Listado:** categoría, evento, fecha ISO UTC, actor, recurso, resultado y disponibilidad de detalle. LogListResponse.details es opcional, se indexa por ID de evento y contiene solo el detalle autorizado de la página.
- **Detalle individual:** resumen, contexto y todos los cambios de la operación; la forma de una edición puntual no pagina los cambios.
- **Fila consultada:** `LogViewedRow` contiene campos autorizados reconstruidos bajo demanda a partir de la referencia protegida; son valores actuales, no una instantánea histórica ni incluyen la clave interna.
- **Detalle masivo:** bulk identifica las cargas Excel y LogChangePage agrupa cambios por fila. total cuenta filas afectadas y columns contiene los nombres/alias de campo disponibles en el evento; son metadatos de columnas, no valores ni nombres de registros. El detalle inicial puede incluir la primera página; las siguientes se solicitan con paginación.
- **Retención y restauración:** DTO para plazos y revisiones por empresa, vista previa, modos admitidos y resultado. Cliente envía la referencia y el modo de restauración, no los valores que se restauran.

LogChange.field conserva una clave estable. label contiene la etiqueta legible del campo o parámetro; las etiquetas que identifican nombres protegidos se proyectan como genéricas cuando no hay permiso para nombres de recursos. En cargas masivas, changeColumns y las etiquetas de sus filas coinciden después de esa proyección, para mantener cada valor debajo de su encabezado. Para cargas Excel, outcome distingue changed y rejected; si falta en eventos existentes se interpreta como changed. Un campo rechazado no contiene before ni after. Los valores ausentes y null se distinguen.

## Privacidad y proyección

LogActor.id, las referencias sensibles y los nombres pueden omitirse según los permisos efectivos del Servidor. Las etiquetas legibles o genéricas se entregan en el DTO; el contrato no convierte IDs de eventos o cambios en nombres de recursos. El permiso `read_advanced_activity` autoriza únicamente la proyección de información sensible de negocio de Actividad; no amplía los permisos de las demás categorías. Los filtros se exponen solo dentro del detalle autorizado y están sujetos a la retención del detalle. Contraseñas y secretos técnicos no forman parte del contrato de auditoría; las limitaciones de detección de secretos se documentan en [Servidor](../../../Servidor/docs/2026-11-28-Loggers/requerimientos.md).

El contexto puede identificar fuente, tabla y reporte. El ID de fuente puede incluirse solo cuando el Servidor autoriza la lectura de nombres, para que Cliente resuelva el origen de alias; no se presenta como etiqueta. El catálogo de alias compartido determina nombres de campos y parámetros. Sin alias, Cliente puede mostrar el nombre original autorizado.

Una carga Excel es un solo evento y conserva filas y campos rechazados sin valores de entrada, mensajes de validación, trazas ni identificadores crudos de fila. Un evento masivo puede agrupar campos aplicados y rechazados en la misma fila. Los filtros de reportes son valores de detalle y su almacenamiento persistente queda cifrado por el Servidor; el contrato solo especifica su forma una vez autorizada la respuesta. El esquema individual existente permanece compatible.

## Listado paginado

LogListQuery acepta filtros opcionales de acción exacta y search. search admite hasta 200 caracteres; el Servidor valida longitud y alcance. Los filtros se aplican antes del conteo y la paginación. Los campos opcionales preservan consumidores anteriores y no requieren una migración de datos.
