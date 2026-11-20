# Requerimientos ejecutables por etapas

## 1. Propósito

Este documento convierte los requerimientos funcionales y no funcionales recibidos en
tareas pequeñas que un agente puede ejecutar una por una. Cada tarea tiene:

- una meta verificable;
- dependencias explícitas;
- el contexto técnico que debe respetarse;
- superficies probables de cambio;
- criterios de aceptación;
- validaciones obligatorias;
- condiciones para detenerse y pedir una decisión.

El documento no autoriza despliegues ni cambios en producción. La promoción de `dev` a
`prod` requiere una decisión operativa explícita y un respaldo previo.

## 2. Fuentes y contexto revisado

### Fuentes funcionales

- Requerimientos adjuntos recibidos el 18 de noviembre de 2026: RF-01 a RF-09 y
  RNF-01 a RNF-02.
- Pendientes indicados en el documento original:
  matriz de roles, mapeo reporte-filtros, textos de ayuda `(i)`, regla de Google,
  postura de recuperación de contraseña y editabilidad de `Tipo de Cliente`.

### Contexto del repositorio

- Servidor: `DATABI-Server`.
- Cliente: `../DATABI-Client`.
- Contratos compartidos: `../databi-sharedtypes`.
- Grafo de dependencias generado: `../../graphs/server.json`,
  `../../graphs/client.json` y `../../graphs/shared_types.json`.
- Resumen del grafo: `../../graphs/global-summary.json`.
- El servidor no usa una carpeta `src`; sus capas principales son
  `controllers/`, `services/`, `models/`, `schemas/`, `routes/`, `middlewares/`,
  `reports/`, `utils/` e `i18n/`.

### Hallazgos que cambian el diseño

1. **Productos y clientes no son modelos propios del servidor.** Se representan
   como tablas de una fuente externa: `ItemInventory` para productos y `Customer`
   para clientes. Sus campos analíticos se agregan mediante `VirtualParam` y se
   guardan en colecciones dinámicas del tenant.
2. **La edición actual es parcial.** El cliente ya edita parámetros virtuales desde
   `RowDetailModal` mediante `PATCH /table-data/:externalDbId/:tableName/:rowKey/params`.
   No existe todavía una edición general y segura de campos físicos de la fila.
3. **Ya existe autorización de pertenencia a compañía**, pero no una autorización
   completa por permiso/rol. `User.roles` es un arreglo de strings y la compañía
   también contiene roles embebidos por negocio; antes de añadir reglas hay que
   decidir el alcance real de cada rol.
4. **La geografía existente es específica de Costa Rica.** Hay rutas y caché para
   provincia, cantón y distrito en la base `GEO_CR`, pero no se identificó un
   catálogo ISO de países.
5. **El reporte de clientes ya soporta agrupación y filtros por parámetros
   reportables**, y existe una demo reproducible en
   `customer-grouping-demo.md`. Sin embargo, el catálogo del reporte
   `customer-list` actualmente declara `filters: []`; la validación de ejecución
   también debe actualizarse cuando se agregue un nuevo parámetro.
6. **Las plantillas de reporte ya tienen `visibleColumns`, pero no sustituyen la
   preferencia solicitada.** RF-03 exige preferencias independientes por usuario y
   tabla, sin obligar a crear una plantilla.
7. **El correo de verificación usa Resend**, no un SMTP genérico. En producción
   requiere `RESEND_API_KEY` y un `EMAIL_FROM` de dominio verificado con SPF/DKIM.
   En desarrollo, sin clave, el enlace se imprime en consola.
8. **El servidor ya tiene textos centralizados.** Los mensajes nuevos deben entrar en
   `i18n/es.ts` y exponerse mediante `getServerTexts()`; no se deben introducir
   mensajes literales en controladores o servicios.

## 3. Reglas de ejecución para cualquier agente

1. Ejecutar una sola tarea por turno, respetando sus dependencias. No implementar una
   tarea marcada como bloqueada.
2. Leer primero los archivos listados en la tarea y buscar helpers existentes antes de
   crear uno nuevo.
3. Reutilizar servicios, adaptadores y contratos compartidos. Si cambia un contrato,
   actualizar servidor, cliente y `databi-sharedtypes` en la misma tarea o dividirlo
   en una tarea dependiente.
4. Toda ruta nueva debe:
   - validar parámetros y body con Zod;
   - exigir autenticación;
   - verificar pertenencia a compañía y permiso requerido;
   - fallar cerrado ante una sesión ausente o un recurso no autorizado.
5. No aceptar nombres de campos arbitrarios para actualizaciones de filas. Usar una
   lista permitida derivada del esquema de la tabla y proteger claves, identificadores,
   campos de sincronización y metadatos.
6. No borrar datos reales como parte de una prueba. Toda limpieza o migración debe
   tener modo `dry-run`, alcance explícito y respaldo previo.
7. No publicar, desplegar, modificar secretos ni apuntar una prueba a `prod` sin
   autorización expresa.
8. Mantener mensajes de servidor en español mediante `getServerTexts()` y mensajes de
   cliente en `DATABI-Client/src/i18n/es.ts`.
9. Cada tarea debe dejar:
   - resumen de cambios;
   - archivos modificados;
   - decisiones tomadas;
   - comandos ejecutados y resultado;
   - pendientes o riesgos.
10. Si una aceptación depende de datos de Don Gonzalo, un proveedor de correo, una
    variable de entorno o una decisión de negocio, detenerse en el punto indicado y
    reportar el bloqueo en lugar de simular éxito.

## 4. Decisiones bloqueantes antes de implementar

Estas decisiones no deben ocultarse dentro del código. Cada una debe confirmarse o
aceptarse como recomendación antes de cerrar las tareas dependientes.

| ID   | Decisión                            | Recomendación para avanzar                                                                                                                                                                                         | Bloquea          |
| ---- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------- |
| D-01 | Alcance de roles                    | Empezar con roles a nivel de compañía: Administrador, Editor/Analista y Visualizador. No introducir alcance por negocio hasta que sea requerido.                                                                   | T02-T03          |
| D-02 | Permisos mínimos                    | `view_reports`, `view_data`, `edit_parameters`, `edit_general_info`, `manage_catalogs`, `manage_visualizations`, `manage_roles`. Administrador posee todos; Editor no administra roles; Visualizador solo lectura. | T02-T05, T09-T10 |
| D-03 | Google OAuth                        | Mantener el comportamiento actual de usuario previamente provisionado y devolver un mensaje accionable; no crear automáticamente compañía hasta definir el onboarding.                                             | T01              |
| D-04 | Tipo de cliente                     | Recomendar valor sugerido editable: Costa Rica propone `Nacional` y otro país propone `Exportación`; el usuario autorizado puede corregirlo.                                                                       | T06              |
| D-05 | Alcance de preferencias de columnas | Aplicarlas al visor de tablas y reportes con una preferencia personal independiente de las plantillas. La clave es `userId + externalDbId + viewType + viewKey`, donde `viewType` es `table` o `report`.           | T08-T10          |
| D-06 | Catálogos de categorías             | Confirmar los nombres finales de parámetros y valores que Don Gonzalo poblará. El código debe permitir administrar valores sin otro despliegue.                                                                    | T04-T05          |
| D-07 | Lista de tooltips                   | Confirmar campos y redacción final. Mientras tanto se puede implementar el mecanismo reusable con textos provisionales claramente marcados.                                                                        | T05              |
| D-08 | Ambiente operativo                  | Confirmar proveedores, dominios, URLs, bases y secretos separados para `dev` y `prod`. El código no puede inferir ni compartir estos valores.                                                                      | T01, T13         |
| D-09 | Parámetros calculados de productos  | Mantener `publicPrice` y `totalQuantity` como numéricos calculados; no convertirlos en dropdowns.                                                                                                                  | T04              |
| D-10 | Edición de campos físicos           | Definir si se actualiza QuickBooks o se crea un override local auditable antes de editar campos sincronizados.                                                                                                     | T05              |
| D-11 | Alcance de catálogos                | Definir si los valores son globales, por compañía o por fuente externa.                                                                                                                                            | T04, T07         |
| D-12 | Identidad del grupo consolidado     | Confirmar nombre técnico, unicidad, desactivación y si un cliente puede pertenecer a más de un grupo.                                                                                                              | T07              |
| D-13 | Correo transaccional de la POC      | Dejar pendiente con el stakeholder el proveedor, dominio/remitente, recepción de respuestas y si la verificación por correo será obligatoria durante la POC. No habilitar envíos reales por decisión implícita.    | T01, T13         |

## 5. Estado y orden de ejecución

`[ ]` significa pendiente. Solo marcar `[x]` después de cumplir los criterios de
aceptación y ejecutar las validaciones de la tarea.

### Fase 0 — Preparación y decisiones

- [ ] T00 — Cerrar decisiones y crear inventario de datos.
- [ ] T01 — Verificar y corregir el flujo de correo y autenticación.

### Fase 1 — Autorización

- [ ] T02 — Diseñar e implementar permisos y roles en servidor.
- [ ] T03 — Aplicar permisos en cliente y administrar roles.

### Fase 2 — Catálogos, clientes y productos

- [ ] T04 — Inventariar, resetear y administrar categorías.
- [ ] T05 — Unificar formulario, edición y ayudas contextuales.
- [ ] T06 — Implementar países y reglas geográficas condicionales.

### Fase 3 — Agrupación y visualizaciones

- [ ] T08 — Persistir preferencias de columnas por usuario y tabla.
- [ ] T09 — Integrar la configuración de columnas en el cliente.

### Fase 4 — Reportes y filtros

- [ ] T10 — Definir filtros por reporte en contratos y servidor.
- [ ] T07 — Añadir cliente consolidado/agrupado.
- [ ] T11 — Mostrar únicamente filtros aplicables en el cliente.

### Fase 5 — Ambientes y aceptación

- [ ] T12 — Preparar la separación operativa `dev`/`prod`.
- [ ] T13 — Ejecutar pruebas integrales en `dev` y preparar promoción.

## 6. Tareas ejecutables

## T00 — Cerrar decisiones y crear inventario de datos

**Objetivo:** convertir los pendientes de negocio en un contrato de implementación
concreto antes de tocar datos o permisos.

**Depende de:** ninguna.

**Leer antes de modificar:**

- `AGENTS.md`
- `models/userModel.ts`
- `models/companyModel.ts`
- `models/virtualParamModel.ts`
- `services/virtualParamService.ts`
- `databi-sharedtypes/src/generalInfoSchema.ts`
- `databi-sharedtypes/src/defaultTablesByExternalDb.ts`
- `reports/strategies/customerListReportStrategy.ts`
- `customer-grouping-demo.md`

**Pasos:**

1. Enumerar, para cada origen soportado, las tablas `Customer` e `ItemInventory`
   disponibles y sus parámetros actuales.
2. Separar campos físicos de origen, parámetros virtuales existentes y parámetros
   que deben crearse.
3. Crear una matriz de parámetros con: nombre técnico, etiqueta, tipo, valores
   válidos, obligatorio, editable, reportable y origen.
4. Registrar explícitamente los nombres de las excepciones numéricas de productos:
   `Tasa de IVA` y `Margen del Cliente`. No asumir que sus nombres técnicos
   coinciden con sus etiquetas.
5. Resolver D-01 a D-12 o dejar cada una marcada como bloqueo con el responsable
   que debe confirmarla.

**Criterios de terminado:**

- Existe una matriz reproducible para no convertir parámetros equivocados.
- Se conoce el alcance de roles, tooltips, `Tipo de Cliente`, países y columnas.
- Se documentaron las excepciones de parámetros calculados y campos sincronizados.
- Ninguna migración se ejecuta todavía sobre datos reales.

**Entregable:** [`INVENTARIO_CLIENTES_PRODUCTOS.md`](./INVENTARIO_CLIENTES_PRODUCTOS.md).

**Validación:** revisión manual de la matriz contra el catálogo de `dev`; si el
catálogo no está disponible, dejar T00 como inventario estático listo para revisión
y reportar el bloqueo antes de T04.

## T01 — Verificar autenticación y dejar correo pendiente de decisión

**Objetivo:** validar la autenticación y sus controles sin comprometer todavía un
proveedor, dominio o remitente de correo para la POC.

**Depende de:** T00 para D-03 y D-08.

**Leer antes de modificar:**

- `services/authService.ts`
- `services/emailVerificationService.ts`
- `utils/mailer.ts`
- `utils/emailTemplates.ts`
- `controllers/authController.ts`
- `routes/authRoutes.ts`
- `DATABI-Client/src/api/authService.ts`
- `DATABI-Client/src/components/login/ForgotPasswordForm.tsx`
- `DATABI-Client/src/app/auth/google/callback/page.tsx`
- `tests/emailVerification.test.ts`
- `tests/passwordReset.test.ts`

**Pasos:**

1. Reproducir registro, reenvío, verificación, login local, recuperación y Google
   usando un transporte de correo de prueba; no usar una cuenta real como fixture.
2. Verificar que un error de Resend no deje una cuenta bloqueada por el cooldown de
   reenvío.
3. Confirmar que registro y reenvío mantienen respuestas y pantallas no enumerables.
4. Implementar la decisión de Google elegida. El comportamiento actual exige que el
   usuario exista previamente (`AUTH_USER_NOT_PROVISIONED`); no cambiarlo por
   creación automática sin una definición completa de onboarding.
5. Añadir textos de error/éxito en las fuentes de i18n correspondientes.
6. Documentar como decisión pendiente del stakeholder el proveedor, dominio,
   remitente, recepción de respuestas y obligatoriedad del correo durante la POC.

**Implementación realizada:** se validaron los flujos de autenticación, Google,
recuperación y verificación mediante transporte de prueba en
`tests/authFlow.test.ts`. La entrega real de correo queda fuera del alcance actual.
El transporte conserva sus barreras para no activar producción por accidente y
la decisión está registrada en [`AUTH_EMAIL_OPERATIONS.md`](./AUTH_EMAIL_OPERATIONS.md).

**Criterios de terminado:**

- Los flujos de autenticación tienen pruebas reproducibles sin enviar correo real.
- Un fallo de transporte no deja una cuenta bloqueada por el cooldown.
- Recuperación de contraseña conserva el mensaje genérico.
- Google tiene una regla única, respuesta clara y prueba automatizada.
- La entrega real, el dominio y el remitente quedan explícitamente pendientes de
  aprobación del stakeholder.

**Validación mínima:**

```powershell
npm test -- --test-name-pattern "email|password"
npm run typecheck
```

Si el script `test` no acepta el selector en el entorno actual, ejecutar los archivos
específicos con `node --import tsx --test`.

## T02 — Diseñar e implementar permisos y roles en servidor

**Objetivo:** implementar RF-01 en backend, donde realmente debe bloquearse el acceso.

**Depende de:** T00 y D-01/D-02.

**Leer antes de modificar:**

- `models/userModel.ts`
- `models/companyModel.ts`
- `middlewares/requireAuth.ts`
- `middlewares/authorize.ts`
- `utils/authorizationUtils.ts`
- `routes/companyRoutes.ts`
- `routes/tableDataRoutes.ts`
- `routes/virtualParamRoutes.ts`
- `routes/reportTemplateRoutes.ts`
- `i18n/es.ts`
- `tests/session.test.ts`

**Pasos:**

1. Elegir una única fuente de verdad para permisos. Si se conserva
   `Company.businesses[].roles`, adaptar el modelo de sesión y la resolución del
   permiso; no dejar dos sistemas parcialmente activos.
2. Definir tipos compartidos para roles/permisos si el cliente los consume.
3. Crear un helper/middleware reusable para requerir un permiso después de
   `requireAuth` y de la comprobación de compañía.
4. Aplicarlo, como mínimo, a:
   - actualización de parámetros;
   - edición de información general;
   - administración de catálogos;
   - configuración de visualizaciones;
   - creación/actualización/eliminación de roles.
5. Agregar endpoints de consulta y administración solo para usuarios autorizados.
6. Mantener respuestas localizadas y fallar con `401` sin sesión y `403` sin permiso.
7. No confiar en `roles` enviados por el cliente ni en una ruta que solo oculte el
   botón.

**Criterios de terminado:**

- Un Visualizador puede consultar lo permitido pero no mutar recursos.
- Un Editor puede editar parámetros/catálogos según D-02 pero no roles.
- Un Administrador puede administrar roles.
- Las pruebas ejercitan rutas exitosas, `401`, `403`, compañía ajena y recurso ajeno.

**Validación mínima:**

```powershell
npm test -- --test-name-pattern "authorization|session|nosql"
npm run typecheck
```

## T03 — Aplicar permisos en cliente y administrar roles

**Objetivo:** hacer consistente la experiencia de RF-01 sin tratar la UI como
frontera de seguridad.

**Depende de:** T02.

**Leer antes de modificar:**

- `DATABI-Client/src/store/authSlice.ts`
- `DATABI-Client/src/components/sideBar/appNavbar.tsx`
- `DATABI-Client/src/app/(dashboard)/centro-de-ajustes/page.tsx`
- `DATABI-Client/src/api/companyService.ts`
- `DATABI-Client/src/i18n/es.ts`

**Pasos:**

1. Exponer permisos efectivos en la sesión o mediante un endpoint autorizado.
2. Crear un helper de UI para ocultar o deshabilitar acciones sin duplicar la
   matriz en cada componente.
3. Añadir la pantalla de administración de roles solo si D-01/D-02 está cerrado.
4. Manejar `403` del servidor con un mensaje localizado y conservar la sesión.
5. Verificar que un usuario que manipula la UI sigue siendo bloqueado por T02.

**Criterios de terminado:**

- La navegación y los botones reflejan los permisos efectivos.
- La pantalla no muestra acciones no autorizadas.
- Hay estado vacío, carga y error para la administración de roles.
- El cliente no codifica un permiso distinto al contrato del servidor.

**Validación:** typecheck/build del cliente y prueba manual con tres usuarios en `dev`.

## T04 — Inventariar, resetear y administrar categorías

**Objetivo:** cumplir RF-05 usando `VirtualParam` y sin destruir valores no
compatibles de manera irreversible.

**Depende de:** T00, T02 y D-06/D-09/D-11.

**Leer antes de modificar:**

- `models/virtualParamModel.ts`
- `services/virtualParamService.ts`
- `controllers/virtualParamController.ts`
- `routes/virtualParamRoutes.ts`
- `schemas/virtualParam.ts`
- `DATABI-Client/src/components/appModals/ParameterModal.tsx`
- `DATABI-Client/src/components/appModals/parameterModalComponents/CategoryOptionsEditor.tsx`
- `DATABI-Client/src/components/appModals/rowDetailModalComponents/ParamValueEditor.tsx`
- `scripts/seed-customer-grouping-demo.ts`

**Pasos:**

1. Implementar o reutilizar un catálogo administrable con estado activo/inactivo,
   evitando borrar categorías referenciadas sin una estrategia de migración.
2. Crear un manifiesto de migración por compañía, fuente, tabla y parámetro.
3. Convertir solo los parámetros listados en el manifiesto a `category`.
4. Conservar `numeric_continuous` o el tipo porcentual de las dos excepciones de
   producto. Validar sus rangos y formato.
5. Para valores antiguos incompatibles, ofrecer `dry-run`, conteo, exportación de
   afectados y aplicación explícita. No usar un `$set` global improvisado.
6. Actualizar validaciones de valores por defecto, carga Excel y edición individual.
7. Permitir que el usuario autorizado cree, edite, desactive y ordene valores sin
   desplegar código.
8. Actualizar el cliente para listas con búsqueda cuando el catálogo sea grande.

**Criterios de terminado:**

- Los parámetros definidos en T00 aparecen como dropdown de categorías.
- Los valores inválidos no se guardan y el error explica el motivo.
- Desactivar un valor no altera históricamente las filas existentes sin una decisión.
- La migración reporta antes/después y puede probarse con la demo sin tocar datos reales.

**Validación mínima:**

```powershell
npm test -- --test-name-pattern "logical|export|nosql"
npm run typecheck
```

Además, ejecutar una migración `dry-run` en `dev` y conservar su reporte.

## T05 — Unificar formulario, edición y ayudas contextuales

**Objetivo:** cumplir RF-06 y RF-07 en el modal de detalle existente, sin crear un
segundo modelo de Cliente o Producto.

**Depende de:** T02 y T04; T00 para la matriz de campos y D-07/D-10.

**Leer antes de modificar:**

- `DATABI-Client/src/components/appModals/RowDetailModal.tsx`
- `DATABI-Client/src/components/appModals/DetailField.tsx`
- `DATABI-Client/src/components/appModals/rowDetailModalComponents/ParamValueEditor.tsx`
- `DATABI-Client/src/components/appModals/rowDetailModalComponents/GeoParamEditor.tsx`
- `DATABI-Client/src/hooks/useEntityEditPrefill.ts`
- `DATABI-Client/src/hooks/useEntityMutation.ts`
- `databi-sharedtypes/src/generalInfoSchema.ts`
- `DATABI-Server/controllers/tableDataController.ts`
- `DATABI-Server/services/virtualParamService.ts`
- `DATABI-Server/schemas/tableData.ts`

**Pasos:**

1. Mantener una fuente declarativa del orden de Información General y Parámetros,
   eliminando duplicados por clave física/parámetro. En `Customer` e
   `ItemInventory`, la pestaña de Parámetros se integra en Información General:
   los parámetros virtuales no lógicos se editan inline y los campos físicos
   permanecen en modo lectura. Las demás tablas conservan la pestaña existente
   hasta definir su migración.
2. Separar visualmente en la última fila de Producto `Tasa de IVA` y `Margen del
Cliente`, con ancho reducido y estructura que permita una futura pestaña.
3. Extender el guardado con una operación segura para campos físicos permitidos y
   parámetros virtuales, o mantener dos operaciones coordinadas si los límites
   transaccionales lo exigen.
4. Validar en servidor tipos, obligatorios, valores de catálogo y campos protegidos.
5. Registrar `updatedAt` y `updatedBy` en el lugar definido por la arquitectura
   central/tenant. No confiar en una fecha enviada por el cliente.
6. Crear un componente reusable de tooltip `(i)` accesible por teclado y lector de
   pantalla. Conectar los textos aprobados en i18n.
7. Mostrar estado de guardado, errores por campo y resultado parcial sin perder
   cambios no guardados.

**Criterios de terminado:**

- Un usuario autorizado edita Información General y Parámetros desde la misma vista.
- `Customer` e `ItemInventory` muestran inicialmente un resumen de solo lectura y
  solo convierten los parámetros virtuales editables en controles al pulsar
  `Editar`; `Cancelar` restaura los valores originales sin cerrar el modal.
- Un Visualizador no puede guardar aunque invoque directamente la API.
- Una fila no puede cambiar su clave, origen, compañía ni metadatos protegidos.
- No quedan campos duplicados en Cliente.
- Todos los tooltips tienen texto localizado y accesible.

**Validación:** pruebas de schemas/servicios, typecheck del cliente y servidor, y
prueba manual de edición parcial, error de validación y error de autorización.

## T06 — Implementar países y reglas geográficas condicionales

**Objetivo:** cumplir RF-08 incorporando países ISO y reutilizando la cascada
costarricense existente.

**Depende de:** T02, T04, T05 y D-04.

**Leer antes de modificar:**

- `DATABI-Server/models/Geographic.ts`
- `DATABI-Server/services/geoQueryService.ts`
- `DATABI-Server/routes/geoRoutes.ts`
- `DATABI-Server/schemas/geo.ts`
- `DATABI-Client/src/api/geoService.ts`
- `DATABI-Client/src/hooks/useGeoData.ts`
- `DATABI-Client/src/hooks/useResolvedGeoLocation.ts`
- `databi-sharedtypes/src/geographic.ts`

**Pasos:**

1. Definir el contrato de país con código ISO estable, nombre localizado y estado
   activo; evitar que la lista dependa de la base `GEO_CR`.
2. Exponer el catálogo con búsqueda/cache y autorización apropiada.
3. Tratar Costa Rica por código, no por comparación frágil de texto.
4. Al elegir Costa Rica, habilitar provincia, cantón y distrito en cascada y limpiar
   selecciones inválidas.
5. Al elegir otro país, deshabilitar y limpiar los tres campos costarricenses.
6. Aplicar `Tipo de Cliente` según D-04 y permitir o bloquear la edición conforme a
   la decisión confirmada.
7. Validar la misma regla en servidor; el cliente solo mejora la UX.

**Criterios de terminado:**

- País tiene búsqueda instantánea y cache.
- Cambiar de Costa Rica a otro país elimina valores geográficos CR antes de guardar.
- No se guarda una combinación de país extranjero con provincia/cantón/distrito CR.
- La cascada existente continúa funcionando y sus errores son localizados.

**Validación:** pruebas de geo existentes, pruebas de schema, typecheck y prueba
manual de cambios de país en `dev`.

## T07 — Añadir cliente consolidado/agrupado

**Objetivo:** cumplir RF-09 y conectar el nuevo parámetro con el reporte de clientes.

**Depende de:** T02, T04, T05 y T10/D-12.

**Leer antes de modificar:**

- `DATABI-Server/reports/strategies/customerListReportStrategy.ts`
- `DATABI-Server/reports/reportRegistry.ts`
- `DATABI-Server/services/reportService.ts`
- `DATABI-Server/services/virtualParamService.ts`
- `databi-sharedtypes/src/generalInfoSchema.ts`
- `databi-sharedtypes/src/defaultTablesByExternalDb.ts`
- `DATABI-Client/src/components/reports/reportColumnUtils.ts`
- `DATABI-Client/src/components/reports/ReportAdvancedFiltersModal.tsx`
- `DATABI-Server/scripts/seed-customer-grouping-demo.ts`

**Pasos:**

1. Elegir nombre técnico estable para el parámetro y registrarlo en T00.
2. Definir si el grupo es un catálogo administrable o un texto libre. La
   recomendación es catálogo administrable para evitar variantes ortográficas.
3. Permitir asignar varios clientes al mismo grupo y crear/asignar grupos con el
   permiso de catálogos.
4. Asegurar que el parámetro aparece en el catálogo enriquecido del reporte y que la
   validación de ejecución lo acepta como `groupBy` y `filterBy`.
5. Incluirlo en el esquema de Información General sin duplicarlo en Parámetros.
6. Añadir tooltip `(i)` localizado explicando su impacto en reportes y dashboards.
7. Extender la demo con un campo de agrupación solo si se puede aislar por
   `demoGroupingKey`.

**Criterios de terminado:**

- Dos o más clientes pueden compartir un grupo.
- El grupo se puede filtrar y usar para agrupar en `customer-list`.
- Se rechazan nombres o parámetros no reportables.
- El cambio no expone datos de otra compañía.

**Validación mínima:**

```powershell
npm run seed:customer-grouping-demo
npm test -- --test-name-pattern "report"
npm run typecheck
```

Ejecutar la demo solo contra `dev` y limpiar exclusivamente sus documentos.

## T08 — Persistir preferencias de columnas por usuario y tabla

**Objetivo:** implementar el backend de RF-03 sin usar plantillas de reporte como
almacenamiento accidental. La misma API admite preferencias del visor de tablas y
de reportes mediante `viewType` y `viewKey`.

**Depende de:** T02, D-05 y T00.

**Leer antes de modificar:**

- `DATABI-Server/models/userModel.ts`
- `DATABI-Server/routes/routes.ts`
- `DATABI-Server/middlewares/authorize.ts`
- `DATABI-Server/schemas/common.ts`
- `DATABI-Server/i18n/es.ts`
- `DATABI-Client/src/components/tableViewer/ColumnSizingMenu.tsx`
- `DATABI-Client/src/store/tableViewerSlice.ts`
- `DATABI-Client/src/types/tableViewer.ts`

**Pasos:**

1. Crear un modelo/colección de preferencias con clave única por
   `userId + externalDbId + viewType + viewKey`.
2. Guardar solo claves de columnas existentes y permitir un orden estable.
3. Añadir GET, PUT y DELETE/reset con schemas Zod y autorización de pertenencia a la
   fuente externa.
4. Resolver defaults desde el esquema vigente de la tabla; eliminar columnas que
   hayan desaparecido y no inventar columnas del body.
5. Evitar cargar preferencias de un usuario o compañía ajenos.
6. Añadir índices y límites de tamaño para que una preferencia no degrade el render.

**Criterios de terminado:**

- La preferencia sobrevive logout/login.
- La preferencia de una tabla no afecta otra tabla ni otro usuario.
- Reset elimina la personalización y devuelve defaults actuales.
- Es idempotente y segura ante columnas removidas.

**Implementación actual:** `UserViewPreference`, servicio y rutas en
`DATABI-Server`, con aislamiento por usuario/fuente y pruebas de creación,
actualización, reset y aislamiento.

**Validación:** pruebas de modelo/servicio/ruta, `npm run typecheck` y prueba de
autorización con dos usuarios.

## T09 — Integrar la configuración de columnas en el cliente

**Objetivo:** completar la UX de RF-03 en las tablas y reportes existentes.

**Depende de:** T08.

**Leer antes de modificar:**

- `DATABI-Client/src/components/tableViewer/DataTable.tsx`
- `DATABI-Client/src/components/tableViewer/DataViewer.tsx`
- `DATABI-Client/src/components/tableViewer/DataViewerContext.tsx`
- `DATABI-Client/src/components/tableViewer/ColumnSizingMenu.tsx`
- `DATABI-Client/src/hooks/useTableViewer.ts`
- `DATABI-Client/src/api/tableDataService.ts`
- `DATABI-Client/src/app/(dashboard)/inicio/page.tsx`

**Pasos:**

1. Añadir un selector accesible de columnas visibles basado en el esquema real,
   reutilizado por reportes y visor de datos.
2. Cargar la preferencia al iniciar la tabla sin bloquear innecesariamente la primera
   carga de datos.
3. Guardar cambios con debounce o una acción explícita; mostrar error si no persiste.
4. Ofrecer “restaurar columnas predeterminadas” en el visor de datos.
5. Mantener al menos una columna identificadora visible y evitar que el selector
   rompa acciones de fila, exportación o responsive layout.
6. No mezclar preferencia de visibilidad con ancho de columna salvo que se defina
   otro contrato.

**Criterios de terminado:**

- Se pueden mostrar/ocultar columnas dinámicamente.
- La configuración persiste por usuario y tabla.
- Reset funciona y la tabla se recupera si el backend está temporalmente indisponible.
- La configuración no requiere crear una plantilla.

**Implementación actual:** el selector reutilizable se encuentra en
`DATABI-Client/src/components/columnVisibility/`; el visor de datos lo abre desde
el menú del visor y los reportes reutilizan el checklist dentro del modal de filtros.
Las modificaciones se guardan con debounce y las plantillas conservan prioridad
durante una ejecución cargada.

**Validación:** pruebas de cliente existentes de `tableViewer`, build/typecheck del
cliente y prueba manual en escritorio y viewport móvil.

## T10 — Definir filtros por reporte en contratos y servidor

**Objetivo:** cumplir la parte de backend de RF-04 y hacer que el catálogo sea la
fuente de verdad.

**Depende de:** T00 y T02. T07 depende de esta tarea.

**Leer antes de modificar:**

- `databi-sharedtypes/src/reports.ts`
- `DATABI-Server/reports/reportTypes.ts`
- `DATABI-Server/reports/reportRegistry.ts`
- `DATABI-Server/reports/reportQuery.ts`
- `DATABI-Server/services/reportService.ts`
- `DATABI-Server/reports/strategies/customerListReportStrategy.ts`
- demás archivos `reports/strategies/*`
- `DATABI-Client/src/components/reports/ReportAdvancedFiltersModal.tsx`
- `DATABI-Client/src/components/reports/ReportViewer.tsx`

**Pasos:**

1. Inventariar cada reporte disponible por origen, tabla requerida, parámetros,
   filtros y operadores soportados.
2. Extender el contrato compartido si `ReportFilterDefinition` no expresa el tipo,
   origen de opciones, obligatoriedad y operadores necesarios.
3. Declarar filtros explícitos por estrategia; no usar `filters: []` como valor
   ambiguo cuando el reporte sí admite filtros por parámetros.
4. Validar en servidor que cada clave, operador y valor pertenece al reporte y a la
   fuente autorizada.
5. Incluir categorías y Cliente Consolidado/Agrupado solo en reportes donde
   correspondan.
6. Mantener la seguridad frente a operadores Mongo y consultas construidas desde
   entrada del usuario.
7. Actualizar aliases, textos y pruebas del catálogo.

**Criterios de terminado:**

- Cada reporte tiene un mapeo documentado y ejecutable de filtros.
- Un filtro irrelevante es rechazado o no se ofrece, según el contrato elegido.
- Un parámetro de otra tabla/origen no puede inyectarse en la consulta.
- `customer-list` soporta correctamente los filtros aprobados y agrupación.

**Validación mínima:**

```powershell
npm test -- --test-name-pattern "report|logical|nosql"
npm run typecheck
npm run build
```

## T11 — Mostrar únicamente filtros aplicables en el cliente

**Objetivo:** completar RF-04 en la interfaz.

**Depende de:** T07 y T10.

**Leer antes de modificar:**

- `DATABI-Client/src/components/reports/ReportAdvancedFiltersModal.tsx`
- `DATABI-Client/src/components/reports/ReportViewer.tsx`
- `DATABI-Client/src/components/reports/reportCatalogUtils.ts`
- `DATABI-Client/src/app/validators/clientReportValidation.ts`
- `DATABI-Client/src/i18n/es.ts`

**Pasos:**

1. Renderizar controles desde la definición del reporte activo, no desde una lista
   global fija.
2. Limpiar del estado los filtros que dejan de aplicar al cambiar de reporte o fuente.
3. Mostrar búsqueda en dropdowns de categorías y grupos con carga/cache adecuados.
4. Mantener validación de fechas, operadores y valores antes de llamar al servidor.
5. Mostrar una explicación localizada cuando un filtro no está disponible.

**Criterios de terminado:**

- Dos reportes con catálogos distintos muestran paneles distintos.
- Los filtros no aplicables no aparecen ni viajan en la solicitud.
- Categorías y Cliente Consolidado/Agrupado aparecen donde T10 los declara.
- Los reportes existentes siguen exportando y agrupando correctamente.

**Validación:** pruebas de validadores/componentes, typecheck/build del cliente y
prueba manual de cambio de reporte con filtros previamente seleccionados.

## T12 — Preparar la separación operativa `dev`/`prod`

**Objetivo:** cumplir RNF-01 sin fingir que una variable de entorno por sí sola
aisla los ambientes.

**Depende de:** T01, T02, T03, T04, T05, T06, T07, T08, T09, T10 y T11.

**Leer antes de modificar:**

- `.env.example`
- `utils/envRules.ts`
- `utils/validateEnv.ts`
- `utils/tenantConnection.ts`
- `utils/multiDbManager.ts`
- `vercel.json`
- `.github/`
- documentación de infraestructura disponible en el proyecto

**Pasos:**

1. Inventariar para cada ambiente URL de cliente, URL de API, Mongo central,
   cluster/BD tenant, `GEO_MONGO_URI`, Resend, Google OAuth y claves de sesión.
2. Confirmar que `dev` y `prod` no comparten bases ni secretos de escritura.
3. Añadir validaciones de arranque para evitar una combinación ambiente/base
   peligrosa; no imprimir secretos.
4. Definir indicador visual inequívoco de `dev` en el cliente.
5. Documentar promoción `dev -> prod`, respaldo, rollback y responsable de aprobación.
6. No ejecutar el despliegue desde esta tarea.

**Criterios de terminado:**

- Las configuraciones están separadas y auditables.
- El servidor falla al arrancar si falta un secreto requerido en el ambiente correcto.
- El cliente identifica claramente `dev`.
- Existe un procedimiento escrito de respaldo y rollback.

**Validación:** revisión de configuración sin secretos, arranque controlado en `dev`
y comprobación de que una URL de `prod` no se usa en pruebas.

## T13 — Ejecutar pruebas integrales en `dev` y preparar promoción

**Objetivo:** verificar todos los RF/RNF antes de considerar una promoción.

**Depende de:** T01-T12.

**Preparación de datos:**

1. Respaldar la base de `dev`.
2. Cargar solo categorías aprobadas en T00/T04.
3. Ejecutar la demo de agrupación con su clave aislada.
4. Crear usuarios de prueba para cada rol y una segunda compañía para probar
   aislamiento.
5. Configurar un transporte de correo de prueba y una prueba real controlada en
   `dev`.

**Matriz mínima de aceptación:**

| Área       | Comprobación                                                                     |
| ---------- | -------------------------------------------------------------------------------- |
| Auth       | Registro, verificación, reenvío, recuperación genérica, login Google según D-03. |
| Roles      | Administrador, Editor y Visualizador contra UI y API, incluyendo `401/403`.      |
| Categorías | Dropdown, búsqueda, desactivación, validación y migración `dry-run`.             |
| Edición    | General + parámetros, campos protegidos, fecha/usuario de modificación.          |
| Geografía  | País CR/no CR, cascada, limpieza y regla de Tipo de Cliente.                     |
| Agrupación | Grupo compartido, filtro, agrupación y aislamiento por compañía.                 |
| Columnas   | Persistencia, reset, usuario/tabla independientes y columnas removidas.          |
| Reportes   | Panel dinámico, filtros válidos, filtros irrelevantes y exportaciones.           |
| Operación  | Indicador `dev`, respaldo, logs sin secretos y no acceso a `prod`.               |

**Validación mínima del servidor:**

```powershell
npm run validate
npm test
npm run test:indicators
```

**Validación mínima del cliente:**

```powershell
npm run typecheck
npm run build
npm test
```

Ejecutar cada comando desde el repositorio correspondiente. Si una prueba falla,
registrar el fallo y corregir la causa relacionada antes de promover.

**Criterios de terminado:**

- La matriz no tiene fallos abiertos de severidad bloqueante.
- Se conservan los reportes de pruebas, migraciones y respaldo.
- Hay aprobación explícita para promover.
- La promoción y el rollback siguen el procedimiento de T12.

## 7. Definición global de terminado

El conjunto se considera terminado únicamente cuando:

- todos los criterios de RF-01 a RF-09 están demostrados en `dev`;
- RNF-01 tiene ambientes realmente separados, no solo nombres diferentes;
- RNF-02 se verifica con tiempos de carga medidos en tablas y dropdowns;
- backend y frontend aplican la misma matriz de permisos;
- los datos de productos/clientes siguen pasando por tablas externas, tenants y
  `VirtualParam`;
- no hay mensajes de servidor nuevos fuera de `i18n/es.ts`;
- las pruebas automatizadas y la matriz manual están archivadas;
- la promoción a `prod` fue aprobada por la persona responsable.

## 8. Formato de ejecución recomendado para un agente

Usar este formato al iniciar cada tarea:

```text
Ejecutaré únicamente TXX.
Dependencias verificadas: ...
Decisiones requeridas: ...
Archivos que revisaré: ...
No modificaré: ...
Validaciones previstas: ...
Condición de bloqueo: ...
```

Usar este formato al finalizar:

```text
TXX: completada | bloqueada
Cambios:
- ...
Validaciones:
- comando: resultado
Evidencia:
- ...
Decisiones/pedientes:
- ...
Riesgos:
- ...
```
