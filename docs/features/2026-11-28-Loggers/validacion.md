# Validación: Registros de actividad

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | [Requerimientos](requerimientos.md) | **Validación** | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Validación: Registros de actividad — Cliente

### Refactor compartido: evidencia vigente

#### Injerencia pendiente: configuración avanzada

- [ ] Validar visualización autorizada de eventos de configuración y cambios de empresa, aislamiento y redacción, sin eventos por lectura. Ejecutar criterios existentes y [validación cruzada](../2026-12-17-Configuracion-avanzada-empresa/validacion.md); no ejecutado.

- [x] `node --test --test-reporter=spec tests\logsPage.test.cjs tests\activityGrantLocalization.test.cjs` (Windows, jsdom): **31/31** aprobadas. [logsPage.test.cjs](../../../apps/databi-client/tests/logsPage.test.cjs) verifica listado y páginas masivas cacheadas, permiso avanzado, localización, foco inicial, carga centrada, revocación con respuesta diferida y cierre definitivo de la selección al cambiar de alcance.
- [x] Restauración desde el modal extraído: la prueba de integración verifica previsualización, confirmación con el modo autorizado, invalidación del listado y permanencia del resultado en el diálogo.
- [x] Retención usa el mismo hook de carga: las pruebas verifican confirmación antes de reducir, revisión actualizada en guardados sucesivos, errores visibles, cancelación al cambiar de empresa y descarte del borrador al revocar acceso.
- [x] `npx.cmd tsc --noEmit` y ESLint focalizado en las dos páginas, el detalle, las transformaciones, el hook compartido y la prueba: aprobados en Windows.
- [x] `git diff --check` aprobado; el paquete conserva exactamente tres Markdown y todos sus enlaces locales resuelven.
- [ ] Repetir el recorrido visual autenticado después del refactor, incluidos anchos estrecho/amplio y retorno de foco al cerrar. No se realizó una nueva inspección en navegador; la evidencia visual de abajo corresponde a la implementación anterior.

### Evidencia anterior y criterios pendientes

- [x] Consultas y filas: `node --test tests\logsPage.test.cjs` (Windows) pasó 20/20 en [logsPage.test.cjs](../../../apps/databi-client/tests/logsPage.test.cjs): permiso específico, campos con ojo, carga diferida, booleanos, alias, moneda `ALL`, periodo, orden, operadores y valores desconocidos. Después del cambio de foco, `node --test --test-name-pattern 'viewed row opens its current data' tests\logsPage.test.cjs` pasó 1/1: título enfocado, tooltip cerrado y acceso posterior por teclado. `npx.cmd tsc --noEmit` y ESLint focalizado pasaron.
- [x] Navegador autenticado: se abrió una fila consultada y un reporte; se observaron los valores actuales, «Sí», «Moneda: Todas», el foco en el título y el nuevo tooltip al pasar el puntero. La carga transitoria se verificó con una respuesta diferida en la prueba, no visualmente; no se probó en ese recorrido la revocación ni el responsive.
- [x] Revisión de código de esta actualización: el API devuelve etiquetas únicas cuando varias columnas protegidas comparten una etiqueta genérica; el detalle inicial y las páginas siguientes conservan la correspondencia exacta con las celdas, y la página del visor obtiene encabezados desde las filas si una respuesta antigua no trae `changeColumns`.

- [x] Revisión estática registrada: filtros y búsqueda forman la consulta paginada y su clave de caché; el Servidor limita la búsqueda a metadatos de resumen no sensibles y 200 caracteres.
- [x] Revisión estática registrada: los detalles ordinarios autorizados vienen en el listado y las páginas masivas posteriores se cargan al navegar; la fila consultada solicita sus valores actuales al abrirse.
- [x] En Windows, `node --test --test-reporter=spec tests/logsPage.test.cjs tests/dataTable.test.cjs tests/dataSourceActivityLog.test.cjs tests/activityGrantLocalization.test.cjs` pasó 60 casos en jsdom, incluyendo paginación, carga, caché y etiquetas.
- [x] `npx.cmd tsc --noEmit` (Windows): typecheck completo de Cliente aprobado.
- [ ] Verificar en navegador autenticado categorías, acciones, estados, filtros, permisos, detalles y presentación responsive. No se pudo hacer el recorrido registrado: la sesión disponible redirigió a /login.
- [ ] Verificar que cambiar o renovar la sesión no permita que una respuesta anterior limpie los permisos de la sesión actual. La revisión estática registró una posible carrera en useInitialSessionSync; no se midió en navegador.
- [ ] Ejecutar pruebas focalizadas para búsqueda paginada y resultados por campo de cargas Excel, incluidos rechazos, fallos y ausencia de cambios aplicados. No se repitieron pruebas después de esos cambios.
- [x] Revisión de código: los encabezados masivos conservan el alias recibido cuando no hay clave localizable y las etiquetas genéricas se alinean con sus celdas; se quitó el tooltip del icono de recurso.
- [ ] Verificar en navegador que todos los detalles usan el icono específico del recurso en azul sin tooltip, que las cargas muestran cada nombre/alias de campo disponible en sus encabezados y que el subtítulo comparte el espaciado amplio de `ActivityResourceLabel`.
- [ ] Verificar que todas las cargas Excel abren DataViewer paginado, incluidas las fallidas sin cambios aplicados, y que cada campo rechazado aparece bajo su columna dinámica como «No aplicado».
- [ ] Confirmar instalación limpia de SharedTypes desde el registro; la versión 0.0.128 está fijada por el consumidor, pero el paquete aún no se publicó.
- [ ] Verificar en UI una importación con varias columnas rechazadas en una fila, mostrando cada columna «No aplicado» en DataViewer.
- [ ] Comparar el detalle de una actualización de parámetro con el de empresa: icono junto al campo, texto anterior/nuevo sin negrita y título sin «Valor del parámetro».

Revisión de código de la implementación anterior: el título común reutiliza el icono específico del recurso en azul y no presenta tooltip; ambos subtítulos comparten mayor separación mediante `ActivityResourceLabel` y `ActivityDetailCard`. `ActivityChangeValue` se reutiliza en cambios puntuales y celdas masivas. La página monta DataViewer para cualquier detalle `bulk`, incluso sin deltas, y el Servidor conserva campos rechazados con `outcome` sin valores del archivo. Los criterios añadidos para múltiples campos rechazados y la comparación visual de actualizaciones quedan pendientes de verificación; no se realizó revisión visual autenticada en esta actualización.
- [x] Revisión de código de esta actualización: los valores `type`, `populationMethod`, `syncMethod` y `status` de parámetros, así como los selectores de sincronización de fuentes, usan los catálogos localizados existentes; los campos de tablas reutilizan los alias de valores y los booleanos las etiquetas del visor. Las claves sin opción asociada mantienen el valor recibido. Los cambios no paginados omiten tooltips que repetirían «Valor anterior» y «Valor nuevo».
- [x] Revisión de código: el registro de apertura de fila es no bloqueante y un fallo de transporte muestra un aviso localizado sin impedir abrir el detalle.
- [x] `npm.cmd run lint -- 'src/app/(dashboard)/registros-de-actividad/page.tsx' src/components/logActivity/activityRecordPresentation.ts src/api/reportServices.ts src/components/reports/ReportFilePreviewDialog.tsx` (Windows): ESLint aprobado.
- [ ] Ejecutar pruebas focalizadas de los valores localizados y revisar visualmente los tooltips en detalles paginados y no paginados. La revisión focalizada de esa actualización quedó pendiente.
- [x] `node --test tests\activityGrantLocalization.test.cjs` (Windows): siete pruebas aprobadas. La prueba del diálogo comprueba la agrupación por recurso, los iconos accesibles de permisos otorgados y revocados sin subtítulos repetidos, roles distintos, traducciones y cambios desconocidos. También se verifican los autores del detalle. ESLint de página y catálogo aprobado; revisión visual autenticada pendiente.
- [ ] Verificar visualmente el detalle de cambios de matriz en una sesión autenticada. La ruta local redirigió a inicio de sesión, por lo que no se pudo abrir el detalle.
- [ ] Verificar en navegador autenticado que la categoría avanzada y los valores sensibles solo se presentan a usuarios con el permiso específico. No se realizó recorrido visual en esta actualización.
- [x] Autor al inicio del subtítulo: `node --test tests\activityGrantLocalization.test.cjs` en Windows cubre usuario, sistema, nombre no disponible, ausencia de contexto y orden frente a fuente y tabla, sin mostrar IDs.
- [ ] Verificar visualmente el autor y el ajuste del subtítulo en anchos estrecho y amplio con sesión autenticada; no se realizó recorrido visual para este cambio.

## Backend (BE) — Validación: Registros de actividad — Servidor

### Criterios y evidencia

#### Injerencia pendiente: configuración avanzada y cobertura de empresa

- `node --import tsx --test tests\loggersFeature.test.ts tests\logSafety.test.ts` pasó 45/45, con advertencias en los fallos de escritura diferida simulados. La [validación cruzada](../2026-12-17-Configuracion-avanzada-empresa/validacion.md) completa sigue pendiente.

- [ ] Auditar cambios efectivos de configuración, campos del perfil, parámetros obligatorios y negocios asociados; excluir lecturas de configuración y no-ops, y comprobar permisos, aislamiento y redacción. Se ampliaron los productores en [companyService](../../../apps/databi-server/services/companyService.ts) y [companyRequiredParameterService](../../../apps/databi-server/services/companyRequiredParameterService.ts), pero la validación integral sigue pendiente. Ejecutar criterios existentes y [validación cruzada](../2026-12-17-Configuracion-avanzada-empresa/validacion.md).

- [x] La apertura de fila registra solo la referencia: `getDataRecordReadTarget` proyecta únicamente la clave y no agrega la etiqueta del registro. `node --import tsx --test --test-name-pattern 'advanced activity encrypts sensitive report filters' tests\\loggersFeature.test.ts` (Windows) pasó 1/1; comprueba que el evento no conserva la etiqueta y que la fila actual se reconstruye bajo demanda. No se migraron eventos históricos.
- [x] Reconstrucción de fila: en Windows, `node --import tsx --test --test-name-pattern 'advanced activity encrypts sensitive report filters' tests\loggersFeature.test.ts` pasó 1/1 en [loggersFeature.test.ts](../../../apps/databi-server/tests/loggersFeature.test.ts). Cubre referencias cifradas sin instantánea, permiso denegado, aislamiento por empresa, claves de texto y numéricas, exclusión de campos, alias y claves anidadas de contraseña y token reconocidos, fila ausente, vencimiento y purga de referencias. `npm.cmd run typecheck` pasó tras estos cambios.
- [ ] Probar con integración la tabla antigua ambigua y la revocación durante la sesión. La detección por nombres y patrones no demuestra la ausencia de secretos arbitrarios en texto libre.
- [x] Atribución de inicio de sesión con membresías múltiples: `node --import tsx --test --test-name-pattern 'user activity is stored once in each company' tests\loggersFeature.test.ts` (Windows) verifica un evento en cada compañía con membresía vigente, incluido el acceso fallido, y ninguno en la colección central.
- [x] En Windows, `node --import tsx --test tests/loggersFeature.test.ts tests/logSafety.test.ts tests/dataSourceActivity.test.ts` pasó 36 casos, y `npm run typecheck` pasó. La prueba de importación confirma formato masivo incluso con un solo cambio.
- [x] Revisión de código de esta actualización: el detalle precargado y las páginas siguientes comparten el mismo mapeo de columnas; las etiquetas genéricas repetidas quedan únicas y cada celda usa la etiqueta de su encabezado.
- [x] Una ejecución anterior de `node --import tsx --test tests/loggersFeature.test.ts` (Windows) pasó 27/27 en [loggersFeature.test.ts](../../../apps/databi-server/tests/loggersFeature.test.ts), con cobertura de filtros cifrados, proyección y permisos. Una ejecución posterior dio 26/27, como se indica arriba; el resultado anterior no acredita la suite actual.
- [x] `node --import tsx --test --test-name-pattern 'Admin receives the advanced activity permission' tests/authorization.test.ts` (Windows): 1/1 prueba aprobada en [authorization.test.ts](../../../apps/databi-server/tests/authorization.test.ts); confirma concesión inicial a Admin sin afectar otros permisos.
- [x] `npm.cmd run typecheck` (Windows): pasó tras agregar las importaciones explícitas del productor de eventos de archivos guardados.

- [x] Suite del Servidor: npm.cmd test pasó 256/256 casos el 2026-12-01.
- [x] Registros de actividad: tests/loggersFeature.test.ts pasó 26/26; autorización pasó 22/22 y recuperación de sincronización pasó 4/4. La evidencia cubre persistencia por empresa, redacción, detalles, carga Excel y varias acciones de dominio.
- [x] npm.cmd run typecheck pasó tras los cambios registrados.
- [x] Revisión estática del script heredado: se identificaron las colecciones antiguas y no se ejecutó el script ni se conectó a bases reales.
- [x] Revisión estática registrada: filtros de categoría, fecha, acción y búsqueda se aplican antes del conteo; search se limita a 200 caracteres y excluye nombres cifrados y deltas.
- [x] Revisión estática: encabezados y cambios de fila usan la misma proyección; se conserva el alias no protegido y la etiqueta genérica sustituye nombres protegidos sin permiso.
- [ ] Ejecutar pruebas de integración para cada productor y confirmar fallos, reintentos idempotentes, atribución a cuentas con membresías en varias Compañías y ausencia de copias por negocio.
- [ ] Probar `outcome` changed/rejected en cargas correctas, parciales y fallidas, incluida carga sin cambios aplicados; verificar ausencia de valores sensibles e identificadores crudos de fila en todos esos casos. No se ejecutaron nuevas pruebas focalizadas para esta cobertura ampliada.
- [ ] Validar permisos de detalle, trazas y nombres en respuestas con permisos activados y desactivados.
- [ ] Medir plan de consulta y latencia de lectura, mutación y carga contra MongoDB de prueba.
- [ ] Completar verificación de retención y restauración. No ejecutar migraciones ni scripts de limpieza heredada como parte de esta validación.
- [ ] Verificar exportaciones/previsualizaciones con sesión autenticada y medir consultas/latencia contra MongoDB de prueba; no se ejecutó navegador ni medición en esta actualización.

Revisión de código de la implementación anterior: `LogChange.outcome` se conserva en sanitización, esquema, persistencia y proyección. Los dos productores Excel registran campos rechazados sin valores; las referencias internas de fila se cifran y no se proyectan como IDs, y los rechazos no guardan claves de negocio ni mensajes. Toda carga usa `bulk`, incluso sin deltas; la respuesta inicial incluye un detalle vacío cuando corresponde para que el visor siga disponible. La validación actualizada se registra en los criterios anteriores; no se ejecutaron consultas contra bases reales.

## Evidencia reciente: cobertura de roles personalizados, resolución de `No disponible`/`Elemento` y regla obligatoria (2026-12-23)

- [x] **SharedTypes:** `tsup --clean`, `typecheck` y `test` → exit 0 (**59/59** pass, incluye `company_role.created/updated/deleted` en [loggers.test.mjs](../../../packages/sharedtypes/tests/loggers.test.mjs) y [featureDocs.test.cjs](../../../packages/sharedtypes/tests/featureDocs.test.cjs)).
- [x] **Servidor:** `typecheck` y ESLint (`i18n/es.ts`, `services/logService.ts`, `services/authorizationService.ts`, `services/companyRequiredParameterService.ts`) → exit 0; pruebas focalizadas (`loggersFeature.test.ts`, `authorization.test.ts`, `dataSourceActivity.test.ts`, `logSafety.test.ts`) → **80/80** pass (cubre cobertura de `LOG_ENTITY_TYPE_LABELS` y ciclo `create`/`no-op`/`update`/`409 delete`/`delete` + redacción de `company_role.*`).
- [x] **Cliente:** `typecheck` y ESLint (`src/i18n/es.ts`, `src/components/logActivity/activityRecordPresentation.ts`, `src/components/logActivity/ActivityLogDetail.tsx`) → exit 0; pruebas focalizadas (`companyActivityLabels.test.cjs`, `logsPage.test.cjs`, `activityGrantLocalization.test.cjs`, `dataSourceActivityLog.test.cjs`, `featureDocs.test.cjs`) → **52/52** pass (cubre cero `No disponible` en todo `LOG_ACTION_CODES`, `Registro de <Tabla>` / `Registro de datos` en vez de `Elemento` y localización de grants `company_role.*`).
- [ ] **Pendiente:** inspección visual autenticada de los registros en navegador y verificación de `logs` en MongoDB Atlas cuando la red/IP permita conexión sin timeout al cluster de `TENANT_CLUSTER_URI`.
- [x] **Preverificación de filas consultadas (`data_record.detail_viewed`):** `getLogPage` verifica por lotes la reconstrucción y marca `hasDetails: false` cuando la fila fue eliminada, el evento es heredado sin `log:v1:` o el detalle venció; el Cliente oculta la acción «Ver detalle» cuando `hasDetails: false` (conservando `hasDetails: true` ante errores transitorios).
- [x] **Localización de parámetros, prefijo único y proyección `bulk` multi-fila (2026-12-23):**
  - Servidor (`logQueryService.ts`): `context.table`, `entity.label`, `change.name` y `change.expression` usan alias de SharedTypes con `canReadResourceNames: true` (y redactados con `false`). `isMultiRowParameterValueUpdate` excluye `entity.type === 'data_record'` y proyecta como `bulk: true` eventos multi-fila de `virtual_parameter_value`; `resolveMissingMultiRowLabels` aplica `getItemTypeReadFilter` y el helper compartido `applyResolvedMultiRowLabels` mantiene paridad entre `getLogPage`, `getLogDetail` y `getLogChanges`. Verificado con `typecheck` y `loggersFeature.test.ts` + `logSafety.test.ts` (**50/50** pass).
  - Cliente (`ActivityLogDetail.tsx`, `activityRecordPresentation.ts`, `registros-de-actividad/page.tsx`): prefijo `<parámetro> · <campo>` solo cuando hay > 1 parámetro distinto; `[]` renderiza `-`; `DataViewer` usa `defaultFitted` sin íconos redundantes por fila; códigos históricos traducidos (`virtual_parameter.category_renamed`, `report_snapshot.emailed`, `logs.detail.read`, `authorization.request.granted`); propiedad muerta `isViewedRow` eliminada de `rows`. Verificado con `typecheck`, `logsPage.test.cjs` y `companyActivityLabels.test.cjs`.

### Criterios pendientes derivados de la auditoría integral del logger (2026-12-27)

- [ ] **Persistencia `await` sin carrera post-commit (`logService.ts`):** verificar en pruebas de integración que tras `assignCompanyUsers`, `removeCompanyAssignment`, `deleteManagedUser`, `createCompanyRole`, `updatePolicy` o `updateVirtualParam`, una lectura inmediata `GET /logs` en el siguiente tick devuelve el evento ya persistido sin depender de `setImmediate`.
- [ ] **Baja y gestión de usuarios (`deleteManagedUser`, `companyAssignmentLog`, `updateProfile`):** verificar que (a) desasignar un empleado y luego eliminarlo desde `Miembros de compañía` registra `managed_user.deleted` en `scopedCompanyId`; (b) eliminar un miembro asignado solo a otra empresa hermana también deja traza en `scopedCompanyId` cuando corresponde; y (c) con `log:read_resource_names`, tanto `managed_user.deleted` como los eventos históricos `company_membership.*` / `managed_user.*` / `auth.*` conservan el nombre del usuario eliminado gracias a `entity.label` cifrado.
- [ ] **Fan-out por `Compañía` (`organizationId`) y guarda `no-op`:** verificar que crear/editar/eliminar un rol o guardar/restaurar la matriz de permisos escribe el evento en todas las `empresas` de la `Compañía`, que guardar una matriz sin cambios (`changes.length === 0`) no incrementa revisión ni crea evento vacío, y que eliminar una empresa registra `company.deleted` en las empresas hermanas activas.
- [ ] **Restauración de membresía, etiquetas de usuario y completitud de productores/localización:** verificar en `logsPage.test.cjs` y `loggersFeature.test.ts` que `ActivityLogDetail` muestra el botón `Restaurar` en eventos `category === 'users'` con `capabilities.restore === true`; que `managed_user.created/updated/deleted` y `company_membership.assign/revoke` presentan sus etiquetas específicas en español; que `renameVirtualParameterCategory` conserva `changes` (`before -> after`); que `getParameterTableTemplate` emite `data_record.exported`; que `updateDataViewerParameterBatch` con 1 fila proyecta el registro editado; que `recordSyncTransition`, `retrySyncTable`, `deletionQueue` y `autoCreateDefaultVirtualParams` conservan `context.dataSource` y `actorId`; y que `companyType`, `enabledItemTypes`, `parameterNames` y `report_template` se renderizan 100% localizados en `ActivityLogDetail`.

## SharedTypes (contrato público) ? Validación: Registros de actividad — SharedTypes

### Criterios y evidencia

- [x] `npm.cmd test` en Windows: compilación y 18/18 pruebas aprobadas; incluye categorías, acciones y permiso en [loggers.test.mjs](../../../packages/sharedtypes/tests/loggers.test.mjs), y compila el contrato `LogViewedRow`. Cliente y Servidor se comprobaron contra el paquete local, no publicado.
- [x] Build y pruebas del paquete: npm.cmd test pasó 14/14 pruebas el 2026-12-01; el comando compila las declaraciones TypeScript y ejecuta la suite del paquete.
- [x] Revisión del paquete candidato: npm.cmd pack --dry-run --json generó 0.0.128; Cliente y Servidor fijaron esa versión en manifiestos y lockfiles.
- [x] Revisión estática registrada: los DTO incluyen filtros opcionales, detalles precargados y outcome opcional para cambios de cargas Excel.
- [x] `npm.cmd run build` pasó después de alinear la fuente TypeScript con el paquete candidato instalado.
- [ ] Publicar 0.0.128 y validar una instalación limpia desde el registro. La consulta registrada devolvió E404 y npm no tenía sesión autenticada; no se publicó.
- [ ] Validar en ambos consumidores los DTO autorizados y no autorizados, incluida búsqueda, referencias sin IDs y cargas Excel fallidas. Las pruebas de consumidores se ejecutaron contra el candidato local, no contra una instalación limpia.

El paquete no se publicó durante esta actualización; la validación local del candidato y la adopción desde el registro siguen pendientes.

- [x] `npm.cmd run build` y `node --test tests\loggers.test.mjs` (Windows): compilación correcta y cuatro pruebas aprobadas, incluida la cobertura del vocabulario compartido.
- [ ] Publicar y adoptar una versión que incluya `getAuthorizationTexts`; Cliente se verificó con un enlace local, no con una instalación limpia del registro.
