# Requerimientos: Registros de actividad

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | **Requerimientos** | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Requerimientos: Registros de actividad — Cliente

### Alcance y dependencias

La página **Registros de actividad** consulta solo eventos permitidos de la empresa activa. Cliente presenta los datos y aplica permisos a la interfaz; el Servidor vuelve a validar cada solicitud y decide qué nombres y detalles puede devolver. La especificación del API y la persistencia está en Servidor; el contrato JSON está en SharedTypes.

No se migran datos de la matriz anterior. La política, sus revisiones y la caché se aíslan por empresa. Al cambiar de empresa, la interfaz descarta respuestas y selecciones de la anterior.

### Tipos, acciones y presentación

Los tipos visibles usan singular: Parámetro, Fuente de datos, Empresa, Usuario, Rol, Reporte, Plantilla, Dato, Actividad y Retención. Plantilla conserva la autorización de la categoría reports, pero se presenta con identidad propia. Las categorías disponibles dependen de los permisos efectivos del Servidor.

| Tipo | Alcance que muestra Cliente |
| --- | --- |
| Parámetro | Nombre autorizado del parámetro; tabla y fuente como contexto. |
| Fuente de datos | Cambios de fuente y resultado terminal de sincronización; Usuario indica la persona o Sistema. |
| Empresa | Cambios de empresa y negocios asociados. |
| Usuario | Cambios de cuenta y asignaciones; incluye las acciones de sesión definidas por Servidor. |
| Rol | Cambios de rol, concesiones y revisiones de la empresa seleccionada. |
| Reporte | Plantillas y cambios de configuración. |
| Plantilla | Identidad propia, categoría autorizada reports y fuente asociada cuando esté disponible. |
| Dato | Edición, exportación y carga. |
| Actividad | Ejecución/exportación de reportes, previsualización/descarga de archivos guardados y apertura explícita del detalle de una fila, incluidos datos sensibles de negocio según la autorización y las limitaciones de redacción del [Servidor](requerimientos.md#datos-permisos-y-redacción). |
| Retención | Cambios en la política de retención. Leer una lista o detalle no crea actividad. |

El listado usa DataViewer y conserva el orden de columnas **Fecha · Hora · Tipo · Acción · Usuario · Recurso · Detalles**. La columna Detalles comunica el resultado con icono, color semántico, tooltip y etiqueta accesible; los contextos de fuente, tabla y reporte no duplican texto visible. No se muestran IDs como nombres. Los nombres de campos, tablas, parámetros y expresiones lógicas usan las claves estables del contrato y los alias existentes de SharedTypes tanto en el Servidor como en el Cliente; si no hay alias, se muestra el nombre original autorizado. Sin permiso de nombres, se presenta la etiqueta genérica recibida del Servidor. En detalles de parámetros, el prefijo `<parámetro> · <campo>` solo se muestra cuando el evento modifica **más de un parámetro distinto**; si todos los cambios pertenecen al mismo parámetro, cada línea muestra únicamente el nombre del campo. Los arreglos vacíos se muestran como `-` (nunca `[]`) y los arreglos de valores simples se separan por coma. Los códigos históricos heredados (p. ej., `virtual_parameter.category_renamed`, `report_snapshot.emailed`, `logs.detail.read`, `authorization.request.granted`) conservan etiquetas legibles en Cliente para no mostrarse como `No disponible`.

### Consultas, filtros y caché

Buscar, fecha inicial/final y tipo autorizado forman parte de la consulta y la clave de caché. Los filtros se aplican antes del conteo y la paginación en el Servidor; el Cliente no descarga todas las páginas para buscar. La búsqueda cubre metadatos de resumen no sensibles, no nombres protegidos ni valores de detalle. Los límites de fecha son inclusivos y el rango inválido no inicia una consulta. Los cambios de filtro vuelven a la página 1; la búsqueda puede usar el debounce existente.

La acción se busca por sus metadatos y permanece visible en el listado; no hay selector de acción ni botón Aplicar filtros. Limpiar filtros restablece los criterios y la página. Los controles pueden ocultarse en conjunto y vuelven a abrirse desde un botón siempre disponible.

La personalización reutiliza los controles de columnas y el contexto del visor. Las siete columnas están visibles inicialmente y no se permite ocultarlas todas. Más acciones presenta directamente las opciones de columnas visibles y ajuste de espacio bajo el título Visor.

#### Patrón de carga de referencia y homogeneización visual

- **Estándar de carga de referencia (modelo para Listados generales y Reportes):** al navegar a **Registros de actividad**, la pantalla renderiza de inmediato su encabezado `SeccionTitleGroup`, el botón `Más acciones`, la tarjeta `Card`, `Ocultar controles` y los filtros deshabilitados, mostrando un único estado continuo de carga dentro de `DataViewer` (`<Spinner className="size-8" />` centrado + `"Cargando registros de actividad…"`, sin ningún parpadeo de estado vacío intermedio) y revelando las filas cargadas con `.databi-reveal`.
- **Pendientes de pulido con shadcn y modales:** sustituir los `<input type="date">` nativos de `Fecha inicial` y `Fecha final` por el componente compartido `DatePicker` de shadcn (`Popover` + `Calendar`, `h-9`, homogéneo con Reportes y Listados generales), y ajustar [ActivityLogDetail](../../../apps/databi-client/src/components/logActivity/ActivityLogDetail.tsx) para usar altura adaptativa `max-h-[90vh] h-auto` en detalles individuales cortos (reservando `h-[90vh]` únicamente cuando el detalle renderiza una tabla `bulk` en `DataViewer`).

#### Organización y aislamiento del estado

La [página de actividad](<../../../apps/databi-client/src/app/(dashboard)/registros-de-actividad/page.tsx>) coordina listado, permisos y filtros. [ActivityLogDetail](../../../apps/databi-client/src/components/logActivity/ActivityLogDetail.tsx) mantiene el estado del evento abierto, su fila reconstruida, sus páginas masivas y la restauración; [activityRecordPresentation](../../../apps/databi-client/src/components/logActivity/activityRecordPresentation.ts) concentra las transformaciones puras de búsqueda, etiquetas y valores.

[useScopedQuery](../../../apps/databi-client/src/hooks/useScopedQuery.ts) comparte carga cancelable, estados de error y caché local acotada a ocho consultas entre listado, detalle y [Retención](<../../../apps/databi-client/src/app/(dashboard)/centro-de-ajustes/retencion-de-registros-de-actividad/page.tsx>). Solo mantiene datos anteriores durante otra carga del mismo alcance. Un cambio de usuario, empresa o permisos descarta los datos del alcance previo y las solicitudes obsoletas no pueden reemplazar el estado vigente; en el listado, filtros y búsqueda también delimitan el alcance. Cambiar la clave del listado cierra su selección, sin reabrirla al regresar. El estado del formulario y las confirmaciones de Retención se reinician al cambiar su contexto autorizado.

Esta reutilización no unifica las reglas de negocio de plantillas ni la obtención de permisos: conservan sus propios ciclos de caducidad, conciliación de ediciones y autorización. La autorización del Servidor y los contratos no cambian.

### Detalles y cargas Excel

Cuando varias columnas protegidas reciben la etiqueta genérica, el API las distingue con sufijos numéricos y mantiene la misma etiqueta como clave de encabezado y celda. El visor no vuelve a sustituir esas claves ni muestra los nombres protegidos.

El GET del listado incluye los detalles autorizados de la página. Abrir un evento ordinario no hace otra solicitud para el mismo evento; la actividad de una fila consultada sí solicita sus valores actuales al Servidor. Las operaciones puntuales muestran todos sus cambios; las cargas Excel usan la forma paginada por filas y precargan la primera página. Solo las páginas posteriores se solicitan al navegar.

Al abrir una fila de Listados generales, Cliente envía el evento sin bloquear la apertura; si no puede enviarlo, informa el fallo con un mensaje localizado y mantiene disponible el detalle.

El detalle de esa actividad solicita los valores actuales a Servidor al abrirse. Un tooltip accesible en la esquina superior de la tarjeta advierte «Valores pueden haber cambiado desde la consulta.». Al abrir el modal el foco va al título, no al tooltip, que sigue disponible por teclado. Durante la carga usa el estado centrado del visor. No se presenta la clave interna ni una copia histórica completa; el Servidor conserva solo la referencia cifrada necesaria para reconstruir la fila. Si no se puede reconstruir la fila, se muestra un error localizado.

Los valores, referencias y trazas se presentan únicamente según las capacidades autorizadas. Los detalles de Actividad (`advanced_activity`) solo se presentan con `log:read_advanced_activity`; no se infiere acceso a partir de `read_detail` ni de permisos de nombres de otras categorías. El permiso permite ver datos sensibles de negocio, pero no está destinado a revelar contraseñas ni secretos técnicos; la detección de secretos tiene las limitaciones descritas por el Servidor. Los valores de filtros y columnas se presentan dentro del detalle autorizado y heredan su retención. Para parámetros, Cliente resuelve los alias con el origen y la tabla del contexto autorizado; el ID de fuente solo se usa para consultar el origen y nunca se muestra.

Los datos consultados de actividad se muestran con el componente de campos de las vistas previas de plantillas y un icono de ojo, sin comparaciones de valor anterior y nuevo. La categoría técnica `advanced_activity` se presenta como «Actividad»; `activity_records` se presenta como «Retención» para distinguir los filtros.

Los filtros de reportes localizan opciones conocidas como la moneda «Todas», periodos, orden y operadores con los catálogos existentes. Los datos reconstruidos localizan booleanos y alias de valores de la tabla cuando el campo puede identificarse inequívocamente. Los valores libres o desconocidos se conservan sin traducir.

Toda carga Excel mantiene el detalle masivo aunque sea correcta, parcial o fallida, tenga una sola fila o no aplique cambios. Los eventos `data_record.updated` y `virtual_parameter.values_updated` que afectan **2 o más registros distintos** (p. ej., propagación de un parámetro sobre varios clientes consolidados) también se proyectan como `bulk: true` en `DataViewer`: la columna «Recurso» muestra el nombre autorizado de cada registro (tomado de `entity.label` o resuelto en lote por `(fuente, tabla, clave)` cuando `read_resource_names` está autorizado y el evento histórico carece de `label`), y cada columna dinámica muestra el parámetro modificado. La columna «Recurso» identifica la fila afectada y cada columna dinámica conserva el nombre o alias recibido; el cliente solo resuelve un alias local cuando el valor recibido es una clave conocida y, si no, muestra ese nombre en vez de reemplazarlo por «Campo». Si el usuario no puede ver nombres protegidos, tanto el encabezado como la celda usan la etiqueta genérica localizada y nunca se exponen IDs crudos. Cada campo rechazado, incluidos varios campos rechazados de una misma fila, aparece en su columna con el estado localizado de no aplicado, sin valor de entrada, clave de negocio, identificador de fila ni mensaje técnico. Una edición puntual de una sola fila conserva todos sus cambios en un detalle no paginado.

Todos los detalles comparten la misma estructura y componentes. El encabezado localizado dice «Detalle del registro» y reutiliza en azul el icono específico del recurso que también aparece en su tarjeta; el icono de recurso no muestra tooltip. La tarjeta conserva ese icono dentro del círculo azul/rojo según el resultado. El subtítulo reutiliza `ActivityResourceLabel`: muestra primero el icono y nombre del autor, incluso cuando no hay contexto, y después fuente, tabla y reporte con separación amplia y uniforme. Para autores de sistema o sin nombre usa las etiquetas localizadas del listado, sin mostrar identificadores. `ActivityChangeValue` presenta valores anterior/nuevo y estados rechazados tanto en cambios individuales como en celdas masivas; el nombre del campo lleva a su izquierda un icono genérico reutilizado y el texto de ambos valores usa peso normal. Las actualizaciones de parámetros conservan el layout de campo y comparación que usan las actualizaciones de empresa; omiten el título redundante «Valor del parámetro». Los valores largos se truncan sin perder acceso al texto completo.

El DataViewer se monta para cualquier evento `bulk`, aunque la carga haya fallado sin registrar filas o no haya aplicado cambios. En cargas fallidas con celdas rechazadas, el evento conserva el campo y el resultado para cada fila agrupada y el visor muestra «No aplicado» bajo la columna del campo correspondiente; no muestra valores inválidos ni mensajes de error. El GET inicial precarga la primera página y el modal solo consulta páginas posteriores al navegar.

La estructura visual, accesibilidad y dimensiones del modal se definen en el [protocolo compartido](../2026-12-01-Modales-y-dialogos/requerimientos.md).

La presentación de valores de cambios usa una resolución común por tipo de recurso y clave estable del campo. Si el campo corresponde a opciones de un selector existente, se reutiliza el catálogo localizado que consume ese selector y se admiten tanto claves enum como valores numéricos del enum. Para campos de tablas, se reutilizan los alias de valores de fuente y tabla definidos en SharedTypes. Los booleanos usan las etiquetas del visor de datos. Los valores libres o sin opción registrada conservan su representación original; la localización no solicita datos adicionales al abrir un registro. En detalles no paginados, los subtítulos visibles «Valor anterior» y «Valor nuevo» no se repiten en tooltips; las celdas del visor pueden conservarlos porque sus valores no incluyen esas etiquetas.

Los cambios de matriz con concesiones `rol:recurso:acción` se agrupan por recurso, con el mismo icono de lápiz de los demás campos. Cada permiso muestra la acción localizada y el rol afectado, precedidos por un icono de otorgado o revocado con etiqueta accesible y tooltip; no se repiten subtítulos de permisos agregados y retirados. La lista usa texto de tamaño pequeño, interlineado amplio y separación entre elementos. Los recursos y acciones usan el mismo catálogo compartido que la matriz; los roles iniciales tienen etiquetas compartidas y las claves de rol desconocidas se conservan. Los valores malformados o con recursos o acciones desconocidos mantienen su representación original como cambios individuales.

### Localización y navegación

En cambios de matriz, los roles afectados aparecen una sola vez en el subtítulo, inmediatamente después del autor, con su icono y tooltip de rol. La lista muestra solo la acción de cada permiso, sin repetir el rol; cuando hay varios roles afectados, cada acción conserva el rol asociado en su título emergente.

Textos, errores, tooltips, nombres accesibles y encabezados usan el catálogo español con getLocaleTexts() o props traducidas. La navegación y las migas de pan usan «Registros de actividad» y «Retención de registros de actividad». No se agregan rutas de compatibilidad.

## Backend (BE) — Requerimientos: Registros de actividad — Servidor

### Alcance

Registrar mutaciones y consultas de negocio aprobadas, en el alcance de empresa definido aquí. La interfaz del Cliente consume el API; SharedTypes define el contrato JSON. Los listados, la navegación y la lectura de actividad no generan eventos.

### Acciones cubiertas

| Tipo | Operaciones |
| --- | --- |
| Parámetro | Alta, cambio y baja; los cambios de carga forman parte del evento de Datos. |
| Fuente de datos | Alta, cambios, tablas donde corresponda y resultado terminal de sincronización manual o automática. |
| Empresa | Alta, cambios, negocios asociados y baja; las revocaciones derivadas van en el mismo evento. |
| Usuario | Cambios de cuenta y asignaciones, invitación, aceptación, verificación, cambios de contraseña, accesos locales exitosos o fallidos de cuentas existentes y cierre explícito. |
| Rol | Cambios de rol personalizado (`company_role.created`, `company_role.updated`, `company_role.deleted`), concesiones y restauración de una revisión de la matriz de esa empresa. |
| Reporte | Cambios de plantilla y ciclo de vida administrativo de archivos guardados. |
| Actividad (`advanced_activity`) | Ejecuciones y exportaciones de reportes, previsualización/descarga de archivos y apertura explícita del detalle de una fila. |
| Datos | Edición puntual, exportación y carga de datos. |
| Retención (`activity_records`) | Cambio de la política de retención. |

**Cobertura actualizada:** `company_business.*`, `company_required_parameters.updated`, `company_advanced_settings.updated`, `data_source.configuration.updated` (incluyendo `homeCurrency`) y `company_role.*` (roles personalizados) ya emiten eventos auditables. El [productor de empresa](../../../apps/databi-server/services/companyService.ts) cubre perfil y negocios asociados; las mutaciones de configuración y autorización deben mantener pruebas de emisión y redacción en [Validación](validacion.md).

**Presentación de recursos de datos (`data` / `data_record`):** el Cliente prioriza la etiqueta autorizada no genérica del recurso; si falta o es genérica y existe una tabla no redactada en `context.table`, muestra `Registro de <Tabla>` (p. ej., `Registro de Cliente`); en caso contrario muestra `Registro de datos` (nunca `Elemento` ni `No disponible`).

### Regla obligatoria para nuevas secciones y features

Toda nueva sección, módulo o operación de mutación/lectura sensible en el monorepo **debe** actualizar el logger de actividad antes de considerarse terminada:

1. **Evaluar alcance auditable:** determinar si la sección introduce mutaciones de negocio o lecturas sensibles (`advanced_activity`). Listados ordinarios, navegación y lectura de la bitácora no generan eventos.
2. **Registrar contrato en SharedTypes:** añadir los nuevos códigos en `LOG_ACTION_CODES` de [src/loggers.ts](../../../packages/sharedtypes/src/loggers.ts) (sin estados de persistencia) y actualizar [tests/loggers.test.mjs](../../../packages/sharedtypes/tests/loggers.test.mjs).
3. **Registrar productor y proyección en Backend:** añadir el tipo de entidad y campos permitidos en `ALLOWED_FIELDS` y `ENTITY_TYPE_BY_ACTION_PREFIX` de [logService.ts](../../../apps/databi-server/services/logService.ts), su etiqueta en `LOG_ENTITY_TYPE_LABELS` de [apps/databi-server/i18n/es.ts](../../../apps/databi-server/i18n/es.ts), y emitir el evento cifrando nombres sensibles y respetando `canReadResourceNames`.
4. **Registrar presentación en Frontend:** añadir traducciones en `actionCodes`, `entityTypes`, `fieldLabels` y (si aplica) `optionLabels` en [apps/databi-client/src/i18n/es.ts](../../../apps/databi-client/src/i18n/es.ts) y [activityRecordPresentation.ts](../../../apps/databi-client/src/components/logActivity/activityRecordPresentation.ts). Prohibido dejar acciones o entidades cayendo en `No disponible` o etiquetas genéricas tipo `Elemento`.
5. **Agregar pruebas de contrato y redacción:** verificar emisión (y no emisión en `no-op` o errores `409`), redacción sin `read_resource_names`, y cobertura de `LOG_ACTION_CODES` y `LOG_ENTITY_TYPE_LABELS` en [companyActivityLabels.test.cjs](../../../apps/databi-client/tests/companyActivityLabels.test.cjs) y [loggersFeature.test.ts](../../../apps/databi-server/tests/loggersFeature.test.ts).
6. **Gobernanza auditable fail-closed en rutas y servicios:** todo endpoint montado en Express debe declarar explícitamente su política de autorización y su contrato de auditoría (`committed_mutation`, `low_latency_telemetry` o `exempt` con justificación tipada) en el manifiesto verificable en CI definido en [RBAC, Facade, and Audit Governance](../2026-12-27-rbac-facade-and-audit-governance/requerimientos.md).

#### Garantías de integridad y correcciones de auditoría (2026-12-27)

1. **Separación entre persistencia confirmada (`await`) y telemetría de baja latencia:** `recordCommittedCompanyLog`, `runWithCompanyLogs` y `withCompanyLogAfterCommit` **deben esperar (`await`) la escritura real en MongoDB** antes de devolver la respuesta HTTP en mutaciones administrativas y de dominio (evitando la carrera donde navegar de inmediato a `Registros de actividad` consulta antes del `setImmediate` y evitando silenciar fallos de índices/transacción). La escritura diferida no bloqueante (`recordCompanyLogWithLowLatency`) queda reservada exclusivamente a telemetría de lectura frecuente (`report.query.executed`, `data_record.detail_viewed`, `report_snapshot.viewed`, `report_snapshot.exported`).
2. **Instantánea cifrada de nombres (`entity.label`) resistente a bajas y cobertura de usuarios sin asignaciones:** toda mutación sobre usuarios y membresías (`company_membership.assign/change/revoke`, `managed_user.created/invited/invitation.accepted/updated/deleted`, cambios de nombre propio en `/auth/account` o `/auth/profile` y eventos `auth.*`) debe persistir `entity.label` cifrado en el momento del evento. En `deleteManagedUser`, el Servidor debe capturar `name`/`email` antes de borrar `User` y escribir el evento en todas las empresas afectadas **más** `scopedCompanyId` (o las empresas de `organizationId` si el usuario tenía `0` asignaciones activas), garantizando que ni el evento de baja ni el historial previo pierdan el nombre del usuario ni desaparezcan al eliminar un miembro previamente desvinculado.
3. **Alcance multi-empresa (`organizationId`) confirmado (`A1`) y permisos iniciales (`A5`):** dado que roles y matriz (`AuthorizationRole`, `AuthorizationPolicy`) afectan a todas las empresas de la `Compañía`, `company_role.created/updated/deleted` y `authorization.policy.updated` (incluida la restauración de revisión con metadato `sourceRevision`, y excluyendo guardados `no-op` con `changes.length === 0`) **deben registrarse en todas las `empresas` activas de la `Compañía`**. Al eliminar una empresa (`company.deleted`), el evento se registra en las empresas hermanas activas de la `Compañía` antes de eliminar `Company`. Por decisión aprobada (`A5`), `Registros de actividad` (`log:read_*`) se mantiene exclusivo de `Administrador` por defecto en `INITIAL_GRANTS` (delegable manualmente desde `Roles y permisos`), y al cancelar una invitación pendiente desde `Usuarios` (`A4`) se registra `managed_user.invitation.revoked` con `entity.label` cifrado del invitado.
4. **Cobertura completa de exportación, edición de 1 fila, sincronización y localización:**
   - `GET /table-data/:externalDbId/:tableName/parameter-template` debe emitir `data_record.exported` igual que `all-params-template`.
   - `POST /virtual-params/:id/rename-category` debe conservar su delta `before -> after` (`'category'` permitido en `ALLOWED_FIELDS.virtual_parameter` + `context.dataSource`) y estar registrado junto con `'report_snapshot.emailed'` (`advanced_activity`) en `LOG_ACTION_CODES`.
   - `updateDataViewerParameterBatch` con 1 sola fila modificada (`changes.length === 1`) debe identificar en `Recurso` el registro de negocio editado (no el nombre del parámetro) con alias localizados de tabla y parámetro.
   - `recordSyncTransition` debe incluir `context.dataSource` / `entity.label` para identificar qué fuente sincronizó, y `retrySyncTable`, `deletionQueue` y `autoCreateDefaultVirtualParams` deben preservar el `actorId` del operador cuando la acción fue iniciada por un usuario.
   - In FE, omit the restore action button and restore preview dialog from `ActivityLogDetail` while no log record is currently restorable (re-enablement stays tracked as a TODO in `plan.md`), render a footer `"Cerrar"` button (`ModalFooter`) across all activity log modals (`ActivityLogDetail` and `ColumnVisibilityModal`), display specific Spanish labels for user/membership actions without generic `MUTATION_CATEGORIES` overrides, and localize all technical values across `company_profile.companyType`, `company_advanced_settings`, `company_required_parameters`, and `report_template` even when the underlying data source was removed or the viewer lacks `data_source:read`.

Al generar un archivo guardado, el evento de ciclo de vida `report_snapshot.completed` mantiene el estado del archivo en Reporte y un evento `report.export.*` de Actividad registra la exportación con sus filtros protegidos. Son registros complementarios: estado del archivo y auditoría sensible de la exportación.

Los accesos de cuenta se guardan una vez en cada Empresa (`Company`) donde la cuenta tiene una membresía vigente, no por negocio. No se registran cuentas desconocidas, cuentas sin Empresa ni flujos de Google. Solo se registra el cierre explícito, no el cambio de empresa, la expiración, renovación o invalidación automática de sesión. Nunca se guardan contraseñas, hashes, tokens ni credenciales.

No registrar navegación, catálogo de reportes, carga o paginación de listados, detalles de empresas/fuentes/parámetros/plantillas/sincronizaciones, preferencias del visor, pruebas de conexión, plantillas Excel vacías, mantenimiento geográfico ni consultas al listado o detalle de Registros de actividad. Abrir explícitamente una fila de Listados generales sí se registra, aunque los datos estén en caché, sin recargar la fila.

El evento de apertura conserva únicamente la referencia necesaria para reconstruir la fila, incluida la clave y la tabla cifradas, no una copia de sus valores ni una etiqueta histórica extraída de ella. Con `log:read_advanced_activity`, `GET /logs/:id/viewed-row` recupera bajo demanda los valores actuales de la fuente y empresa correspondientes, filtrando campos y claves de credenciales; no afirma que sean los valores históricos. La respuesta no expone la clave interna y no se almacena en caché HTTP. Si la fila o fuente ya no existen, la tabla anterior no puede identificarse inequívocamente, el evento es heredado sin referencia cifrada `log:v1:` o el detalle venció, `getLogPage` preverifica la disponibilidad en lotes por `(fuente, tabla)` y marca `hasDetails: false` para que el Cliente oculte/no habilite la apertura del modal; ante errores transitorios de lectura conserva `hasDetails: true` para no ocultar registros válidos. Los eventos anteriores pueden reconstruirse si su tabla se identifica sin ambigüedad. Al vencer la retención del detalle, se eliminan también las referencias cifradas de fila y tabla.

La exclusión de secretos al reconstruir se basa en nombres de campo y claves reconocibles y en redacción de patrones conocidos, también dentro de objetos y arreglos. No garantiza detectar una contraseña o credencial arbitraria almacenada como texto libre o bajo un nombre no identificable; esas fuentes no deben tratarse como verificadas para este acceso sin controles adicionales.

Una exportación autorizada que falla después de iniciarse conserva el resultado. No registrar cada rechazo de validación o permiso. Una carga Excel genera un evento de empresa aunque no aplique cambios; no produce eventos por parámetro ni persiste el archivo.

### Persistencia y transacciones

La única ubicación es la colección logs en la base de datos de cada Empresa (`Company`, tenant DB). Esa colección es común a sus negocios asociados; no existe una colección central de DATABI ni almacenamiento por negocio. Eventos, deltas, política de retención y vistas previas temporales de restauración viven allí. El listado y el detalle se limitan a la empresa activa autorizada. No se migran ni copian eventos heredados.

Solo las mutaciones de Datos guardan filas y evento dentro de la misma transacción de empresa. Si falla la escritura del evento, se revierten las filas y el API responde error. Si falla la mutación, no queda un evento de éxito; un resultado fallido aprobado se guarda tras la reversión y sin deltas revertidos.

Para los demás tipos, el evento se escribe después de confirmar el cambio. Un fallo de auditoría no revierte cambios de negocio. Los reintentos no duplican el cambio ni el evento. Cada productor de dominio decide si el recurso realmente cambió; no inferirlo solo del método HTTP o del estado de respuesta.

### Datos, permisos y redacción

En cargas masivas, si varias columnas protegidas coinciden en la etiqueta genérica, la proyección les asigna sufijos numéricos únicos y aplica cada etiqueta igual en el encabezado y sus celdas, sin revelar los nombres protegidos.

Persistir ID interno, categoría, acción, fecha UTC, actor, recurso, resultado y correlación; los cambios incluyen solo campos permitidos y deltas efectivos. Eliminar credenciales, cookies, tokens, cuerpos, URLs crudas y errores sin depurar. Los nombres sensibles se guardan cifrados; la apertura de una fila debe ajustarse a la restricción de referencias de la sección anterior.

El permiso log:read_resource_names controla la proyección de nombres de actores, recursos, fuentes, tablas y valores de referencia para las categorías existentes. En `advanced_activity`, el permiso específico log:read_advanced_activity autoriza además ver información sensible de negocio, incluidos nombres, etiquetas de fila y valores de filtros de reportes; sin él, la categoría, el actor, el recurso y sus detalles no se devuelven. Los valores de filtros y columnas se guardan cifrados con el cifrado autenticado existente y se descifran solo al proyectar un evento avanzado autorizado; las claves internas de fila y los nombres sensibles también se guardan cifrados. Los valores de detalle se eliminan al vencer `detailDays`. Contraseñas, hashes, tokens, cookies y credenciales técnicas siguen excluidos, las claves sensibles reconocidas por el sanitizador se eliminan antes del cifrado, y las claves de paginación (`page`, `pageSize`) nunca se persisten en `filters` ni se exponen al proyectar eventos de actividad. Los filtros y sus valores no forman parte de la búsqueda ni de los metadatos indexados.

Con `read_resource_names`, el API devuelve datos legibles; sin él, omite IDs sensibles y entrega etiquetas genéricas localizadas. El ID de fuente solo se incluye autorizado para resolver alias; nunca se presenta como nombre. Las etiquetas de campo/parámetro son metadatos de esquema, pero una etiqueta que identifique un nombre protegido también se sustituye por la etiqueta genérica cuando falta el permiso. En cargas masivas, encabezados y cambios de fila reciben la misma etiqueta proyectada para que la columna conserve su alineación. Las etiquetas de parámetros usan los alias de SharedTypes según origen y tabla; sin alias se conserva la etiqueta disponible solo si no es un nombre protegido.

El API vuelve a validar empresa, categoría, detalle, trazas, nombres, retención y restauración en cada solicitud. La autorización del Cliente solo controla la presentación. El permiso de detalle general no permite leer los detalles de `advanced_activity`; esa categoría requiere su permiso específico. No incluir cambios cuyo before y after sean equivalentes; una edición sin cambios efectivos no genera evento.

### Consulta y respuesta

El GET paginado combina empresa, categorías autorizadas, límites inclusivos de fecha, acción exacta, búsqueda y página antes del conteo. search se limita a 200 caracteres y solo examina metadatos de resumen no sensibles. Nombres de actor/recurso y valores detallados quedan excluidos. La caché del Cliente separa empresa, permisos, filtros y página.

El listado puede incluir un mapa details por ID de evento cuando el usuario tiene permiso de detalle, trazas o acceso a `advanced_activity`. Reutiliza la página de eventos consultada; aplica la proyección antes de serializar. Los detalles individuales incluyen todos sus cambios y los masivos solo la primera página. Si no hay detalles autorizados, se omite el mapa. Se conserva el endpoint individual por compatibilidad y las lecturas no generan eventos.

Toda carga Excel se representa como bulk, incluso si es correcta, parcial o fallida, tiene una sola fila o no produce deltas aplicados. La página agrupa filas afectadas; total cuenta filas y columns incluye todos los campos aplicados o rechazados. El contrato marca cada campo como changed o rejected. Para un rechazo solo se persiste la referencia interna segura de fila, el campo autorizado y el resultado; no valores, claves de negocio, identificadores crudos de fila ni mensajes técnicos. Una edición puntual de una fila devuelve todos sus cambios sin paginar.

### Retención y restauración

El detalle de cambios se conserva 30 días por defecto y el evento seis meses. Al vencer el detalle, se retiran sus valores y se conserva el resumen autorizado; al vencer el evento, se elimina el evento. La purga no genera actividad.

La restauración revalida permiso, retención, estado y versión al confirmar. No altera el evento original ni restaura campos excluidos o vencidos. La vista previa expira y se almacena en la colección logs de la Empresa (`Company`).

#### Productores y cobertura

La presencia de un punto de integración no prueba que tenga cobertura; cada productor requiere la evidencia de [Validación](validacion.md).

| Dominio | Punto de integración |
| --- | --- |
| Parámetros | [virtualParamService](../../../apps/databi-server/services/virtualParamService.ts) |
| Fuentes y sincronización | [externalDbService](../../../apps/databi-server/services/externalDbService.ts) · [syncRunService](../../../apps/databi-server/services/syncRunService.ts) |
| Empresa | [companyService](../../../apps/databi-server/services/companyService.ts) |
| Usuario y permisos | [authController](../../../apps/databi-server/controllers/authController.ts) · [userService](../../../apps/databi-server/services/userService.ts) · [authorizationService](../../../apps/databi-server/services/authorizationService.ts) |
| Rol | [authorizationService](../../../apps/databi-server/services/authorizationService.ts) |
| Reporte | [reportTemplateService](../../../apps/databi-server/services/reportTemplateService.ts) · [reportController](../../../apps/databi-server/controllers/reportController.ts) |
| Datos | [tableDataController](../../../apps/databi-server/controllers/tableDataController.ts) · [tableDataService](../../../apps/databi-server/services/tableDataService.ts) |
| Retención | [logRetentionService](../../../apps/databi-server/services/logRetentionService.ts) · [logController](../../../apps/databi-server/controllers/logController.ts) |

## SharedTypes (contrato público) ? Requerimientos: Registros de actividad — SharedTypes

### Alcance

SharedTypes define los DTO JSON y las claves de acciones compartidas por Servidor y Cliente. La persistencia, la autorización en ejecución y la presentación pertenecen a esas capas.

### Categorías y acciones

Las categorías públicas son Parámetro, Fuente de datos, Empresa, Usuario, Rol, Reporte, Datos, Actividad y Retención. La categoría técnica `advanced_activity` se presenta como Actividad, usa el permiso `read_advanced_activity` e identifica consultas/exportaciones de reportes, previsualizaciones/descargas de archivos y aperturas de detalles de filas. Rol reúne cambios de roles y concesiones; los cambios sobre una cuenta y sus asignaciones pertenecen a Usuario. Plantilla se presenta en Cliente con identidad propia, pero usa la categoría autorizada Reporte. La lista vigente de acciones y permisos está en [src/loggers.ts](../../../packages/sharedtypes/src/loggers.ts) y [src/authorization.ts](../../../packages/sharedtypes/src/authorization.ts).

El catálogo español de recursos y acciones de autorización, junto con etiquetas para roles iniciales, se exporta desde [authorizationTexts](../../../packages/sharedtypes/src/authorizationTexts.ts). La matriz y el detalle de sus cambios lo comparten; las claves de concesión almacenadas y los DTO no cambian.

La actividad de cuenta puede atribuirse a cada Empresa (`Company`) de la cuenta según las reglas del Servidor. El contrato de política de autorización y sus revisiones opera sobre la `Compañía` (`Organization`) manteniendo `companyId` de contexto en las consultas. El actor Sistema representa operaciones automáticas. La retención se presenta como Retención y usa el recurso Política de retención.

### DTO públicos

- **Listado:** categoría, evento, fecha ISO UTC, actor, recurso, resultado y disponibilidad de detalle. LogListResponse.details es opcional, se indexa por ID de evento y contiene solo el detalle autorizado de la página.
- **Detalle individual:** resumen, contexto y todos los cambios de la operación; la forma de una edición puntual no pagina los cambios.
- **Fila consultada:** `LogViewedRow` contiene campos autorizados reconstruidos bajo demanda a partir de la referencia protegida; son valores actuales, no una instantánea histórica ni incluyen la clave interna.
- **Detalle masivo:** bulk identifica las cargas Excel y LogChangePage agrupa cambios por fila. total cuenta filas afectadas y columns contiene los nombres/alias de campo disponibles en el evento; son metadatos de columnas, no valores ni nombres de registros. El detalle inicial puede incluir la primera página; las siguientes se solicitan con paginación.
- **Retención y restauración:** DTO para plazos y revisiones por empresa, vista previa, modos admitidos y resultado. Cliente envía la referencia y el modo de restauración, no los valores que se restauran.

LogChange.field conserva una clave estable. label contiene la etiqueta legible del campo o parámetro; las etiquetas que identifican nombres protegidos se proyectan como genéricas cuando no hay permiso para nombres de recursos. En cargas masivas, changeColumns y las etiquetas de sus filas coinciden después de esa proyección, para mantener cada valor debajo de su encabezado. Para cargas Excel, outcome distingue changed y rejected; si falta en eventos existentes se interpreta como changed. Un campo rechazado no contiene before ni after. Los valores ausentes y null se distinguen.

### Privacidad y proyección

LogActor.id, las referencias sensibles y los nombres pueden omitirse según los permisos efectivos del Servidor. Las etiquetas legibles o genéricas se entregan en el DTO; el contrato no convierte IDs de eventos o cambios en nombres de recursos. El permiso `read_advanced_activity` autoriza únicamente la proyección de información sensible de negocio de Actividad; no amplía los permisos de las demás categorías. Los filtros se exponen solo dentro del detalle autorizado y están sujetos a la retención del detalle. Contraseñas y secretos técnicos no forman parte del contrato de auditoría; las limitaciones de detección de secretos se documentan en Servidor.

El contexto puede identificar fuente, tabla y reporte. El ID de fuente puede incluirse solo cuando el Servidor autoriza la lectura de nombres, para que Cliente resuelva el origen de alias; no se presenta como etiqueta. El catálogo de alias compartido determina nombres de campos y parámetros. Sin alias, Cliente puede mostrar el nombre original autorizado.

Una carga Excel es un solo evento y conserva filas y campos rechazados sin valores de entrada, mensajes de validación, trazas ni identificadores crudos de fila. Un evento masivo puede agrupar campos aplicados y rechazados en la misma fila. Los filtros de reportes son valores de detalle y su almacenamiento persistente queda cifrado por el Servidor; el contrato solo especifica su forma una vez autorizada la respuesta. El esquema individual existente permanece compatible.

### Listado paginado

LogListQuery acepta filtros opcionales de acción exacta y search. search admite hasta 200 caracteres; el Servidor valida longitud y alcance. Los filtros se aplican antes del conteo y la paginación. Los campos opcionales preservan consumidores anteriores y no requieren una migración de datos.
