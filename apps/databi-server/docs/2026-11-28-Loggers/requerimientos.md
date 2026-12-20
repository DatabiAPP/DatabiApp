# Requerimientos: Registros de actividad — Servidor

[Plan](plan.md) · [Requerimientos](requerimientos.md) · [Validación](validacion.md) · [Constitución](../../constitución.md)

## Alcance

Registrar mutaciones y consultas de negocio aprobadas, en el alcance de empresa definido aquí. La [interfaz del Cliente](../../../Cliente/databi-app/docs/2026-11-28-Loggers/requerimientos.md) consume el API; [SharedTypes](../../../DATABI-SharedTypes/docs/2026-11-29-Loggers/requerimientos.md) define el contrato JSON. Los listados, la navegación y la lectura de actividad no generan eventos.

## Acciones cubiertas

| Tipo | Operaciones |
| --- | --- |
| Parámetro | Alta, cambio y baja; los cambios de carga forman parte del evento de Datos. |
| Fuente de datos | Alta, cambios, tablas donde corresponda y resultado terminal de sincronización manual o automática. |
| Empresa | Alta, cambios, negocios asociados y baja; las revocaciones derivadas van en el mismo evento. |
| Usuario | Cambios de cuenta y asignaciones, invitación, aceptación, verificación, cambios de contraseña, accesos locales exitosos o fallidos de cuentas existentes y cierre explícito. |
| Rol | Cambios de rol y concesiones; restauración de una revisión de la matriz de esa empresa. |
| Reporte | Cambios de plantilla y ciclo de vida administrativo de archivos guardados. |
| Actividad (`advanced_activity`) | Ejecuciones y exportaciones de reportes, previsualización/descarga de archivos y apertura explícita del detalle de una fila. |
| Datos | Edición puntual, exportación y carga de datos. |
| Retención (`activity_records`) | Cambio de la política de retención. |

**Cobertura no demostrada:** el [productor de empresa](../../services/companyService.ts) incluye solo nombre y actividad económica en los cambios de perfil; las operaciones de negocios asociados y el guardado de [parámetros obligatorios](../../services/companyRequiredParameterService.ts) no producen eventos en esos servicios. La tabla anterior expresa alcance requerido, no evidencia de cobertura completa. La auditoría efectiva de esas operaciones y de la futura [configuración avanzada](../2026-12-17-Configuracion-avanzada-empresa/requerimientos.md) está pendiente de implementación y pruebas.

Al generar un archivo guardado, el evento de ciclo de vida `report_snapshot.completed` mantiene el estado del archivo en Reporte y un evento `report.export.*` de Actividad registra la exportación con sus filtros protegidos. Son registros complementarios: estado del archivo y auditoría sensible de la exportación.

Los accesos de cuenta se guardan una vez en cada Compañía donde la cuenta tiene una membresía vigente, no por negocio. No se registran cuentas desconocidas, cuentas sin Compañía ni flujos de Google. Solo se registra el cierre explícito, no el cambio de empresa, la expiración, renovación o invalidación automática de sesión. Nunca se guardan contraseñas, hashes, tokens ni credenciales.

No registrar navegación, catálogo de reportes, carga o paginación de listados, detalles de empresas/fuentes/parámetros/plantillas/sincronizaciones, preferencias del visor, pruebas de conexión, plantillas Excel vacías, mantenimiento geográfico ni consultas al listado o detalle de Registros de actividad. Abrir explícitamente una fila de Listados generales sí se registra, aunque los datos estén en caché, sin recargar la fila.

El evento de apertura conserva únicamente la referencia necesaria para reconstruir la fila, incluida la clave y la tabla cifradas, no una copia de sus valores ni una etiqueta histórica extraída de ella. Con `log:read_advanced_activity`, `GET /logs/:id/viewed-row` recupera bajo demanda los valores actuales de la fuente y empresa correspondientes, filtrando campos y claves de credenciales; no afirma que sean los valores históricos. La respuesta no expone la clave interna y no se almacena en caché HTTP. Si la fila o fuente ya no existen, la tabla anterior no puede identificarse inequívocamente o el detalle venció, se informa que no está disponible. Los eventos anteriores pueden reconstruirse si su tabla se identifica sin ambigüedad. Al vencer la retención del detalle, se eliminan también las referencias cifradas de fila y tabla.

La exclusión de secretos al reconstruir se basa en nombres de campo y claves reconocibles y en redacción de patrones conocidos, también dentro de objetos y arreglos. No garantiza detectar una contraseña o credencial arbitraria almacenada como texto libre o bajo un nombre no identificable; esas fuentes no deben tratarse como verificadas para este acceso sin controles adicionales.

Una exportación autorizada que falla después de iniciarse conserva el resultado. No registrar cada rechazo de validación o permiso. Una carga Excel genera un evento de empresa aunque no aplique cambios; no produce eventos por parámetro ni persiste el archivo.

## Persistencia y transacciones

La única ubicación es la colección logs en la base existente de cada Compañía. Esa colección es común a sus negocios asociados; no existe una colección central de DATABI ni almacenamiento por negocio. Eventos, deltas, política de retención y vistas previas temporales de restauración viven allí. El listado y el detalle se limitan a la empresa activa autorizada. No se migran ni copian eventos heredados.

Solo las mutaciones de Datos guardan filas y evento dentro de la misma transacción de empresa. Si falla la escritura del evento, se revierten las filas y el API responde error. Si falla la mutación, no queda un evento de éxito; un resultado fallido aprobado se guarda tras la reversión y sin deltas revertidos.

Para los demás tipos, el evento se escribe después de confirmar el cambio. Un fallo de auditoría no revierte cambios de negocio. Los reintentos no duplican el cambio ni el evento. Cada productor de dominio decide si el recurso realmente cambió; no inferirlo solo del método HTTP o del estado de respuesta.

## Datos, permisos y redacción

En cargas masivas, si varias columnas protegidas coinciden en la etiqueta genérica, la proyección les asigna sufijos numéricos únicos y aplica cada etiqueta igual en el encabezado y sus celdas, sin revelar los nombres protegidos.

Persistir ID interno, categoría, acción, fecha UTC, actor, recurso, resultado y correlación; los cambios incluyen solo campos permitidos y deltas efectivos. Eliminar credenciales, cookies, tokens, cuerpos, URLs crudas y errores sin depurar. Los nombres sensibles se guardan cifrados; la apertura de una fila debe ajustarse a la restricción de referencias de la sección anterior.

El permiso log:read_resource_names controla la proyección de nombres de actores, recursos, fuentes, tablas y valores de referencia para las categorías existentes. En `advanced_activity`, el permiso específico log:read_advanced_activity autoriza además ver información sensible de negocio, incluidos nombres, etiquetas de fila y valores de filtros de reportes; sin él, la categoría, el actor, el recurso y sus detalles no se devuelven. Los valores de filtros y columnas se guardan cifrados con el cifrado autenticado existente y se descifran solo al proyectar un evento avanzado autorizado; las claves internas de fila y los nombres sensibles también se guardan cifrados. Los valores de detalle se eliminan al vencer `detailDays`. Contraseñas, hashes, tokens, cookies y credenciales técnicas siguen excluidos, y las claves sensibles reconocidas por el sanitizador se eliminan antes del cifrado. Los filtros y sus valores no forman parte de la búsqueda ni de los metadatos indexados.

Con `read_resource_names`, el API devuelve datos legibles; sin él, omite IDs sensibles y entrega etiquetas genéricas localizadas. El ID de fuente solo se incluye autorizado para resolver alias; nunca se presenta como nombre. Las etiquetas de campo/parámetro son metadatos de esquema, pero una etiqueta que identifique un nombre protegido también se sustituye por la etiqueta genérica cuando falta el permiso. En cargas masivas, encabezados y cambios de fila reciben la misma etiqueta proyectada para que la columna conserve su alineación. Las etiquetas de parámetros usan los alias de SharedTypes según origen y tabla; sin alias se conserva la etiqueta disponible solo si no es un nombre protegido.

El API vuelve a validar empresa, categoría, detalle, trazas, nombres, retención y restauración en cada solicitud. La autorización del Cliente solo controla la presentación. El permiso de detalle general no permite leer los detalles de `advanced_activity`; esa categoría requiere su permiso específico. No incluir cambios cuyo before y after sean equivalentes; una edición sin cambios efectivos no genera evento.

## Consulta y respuesta

El GET paginado combina empresa, categorías autorizadas, límites inclusivos de fecha, acción exacta, búsqueda y página antes del conteo. search se limita a 200 caracteres y solo examina metadatos de resumen no sensibles. Nombres de actor/recurso y valores detallados quedan excluidos. La caché del Cliente separa empresa, permisos, filtros y página.

El listado puede incluir un mapa details por ID de evento cuando el usuario tiene permiso de detalle, trazas o acceso a `advanced_activity`. Reutiliza la página de eventos consultada; aplica la proyección antes de serializar. Los detalles individuales incluyen todos sus cambios y los masivos solo la primera página. Si no hay detalles autorizados, se omite el mapa. Se conserva el endpoint individual por compatibilidad y las lecturas no generan eventos.

Toda carga Excel se representa como bulk, incluso si es correcta, parcial o fallida, tiene una sola fila o no produce deltas aplicados. La página agrupa filas afectadas; total cuenta filas y columns incluye todos los campos aplicados o rechazados. El contrato marca cada campo como changed o rejected. Para un rechazo solo se persiste la referencia interna segura de fila, el campo autorizado y el resultado; no valores, claves de negocio, identificadores crudos de fila ni mensajes técnicos. Una edición puntual de una fila devuelve todos sus cambios sin paginar.

## Retención y restauración

El detalle de cambios se conserva 30 días por defecto y el evento seis meses. Al vencer el detalle, se retiran sus valores y se conserva el resumen autorizado; al vencer el evento, se elimina el evento. La purga no genera actividad.

La restauración revalida permiso, retención, estado y versión al confirmar. No altera el evento original ni restaura campos excluidos o vencidos. La vista previa expira y se almacena en la colección logs de la Compañía.

### Productores y cobertura

La presencia de un punto de integración no prueba que tenga cobertura; cada productor requiere la evidencia de [Validación](validacion.md).

| Dominio | Punto de integración |
| --- | --- |
| Parámetros | [virtualParamService](../../services/virtualParamService.ts) |
| Fuentes y sincronización | [externalDbService](../../services/externalDbService.ts) · [syncRunService](../../services/syncRunService.ts) |
| Empresa | [companyService](../../services/companyService.ts) |
| Usuario y permisos | [authController](../../controllers/authController.ts) · [userService](../../services/userService.ts) · [authorizationService](../../services/authorizationService.ts) |
| Rol | [authorizationService](../../services/authorizationService.ts) |
| Reporte | [reportTemplateService](../../services/reportTemplateService.ts) · [reportController](../../controllers/reportController.ts) |
| Datos | [tableDataController](../../controllers/tableDataController.ts) · [tableDataService](../../services/tableDataService.ts) |
| Retención | [logRetentionService](../../services/logRetentionService.ts) · [logController](../../controllers/logController.ts) |
