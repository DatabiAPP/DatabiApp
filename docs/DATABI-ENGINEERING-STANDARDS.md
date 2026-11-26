# Estándares de arquitectura y refactorización de DATABI

## Alcance

Este documento adapta el estándar full-stack de reutilización y refactorización a
la arquitectura actual de DATABI. Sus reglas aplican al código nuevo y a los
módulos que se modifiquen; no requieren una migración global del código legado.

La arquitectura actual está dividida en tres repositorios:

- **Client**: Next.js App Router, React, Redux, hooks, `api/` services y un
  `apiClient` centralizado.
- **Server**: Express. Las rutas y middlewares adaptan HTTP; los controladores
  validan/serializan y delegan en servicios, que usan modelos Mongoose.
- **SharedTypes**: paquete npm versionado que publica contratos TypeScript y
  utilidades puras para Client y Server.

Los términos **MUST**, **MUST NOT**, **SHOULD**, **SHOULD NOT** y **MAY** se
interpretan según RFC 2119.

## Reutilización y abstracciones

- **MUST** evitar duplicar conocimiento de negocio: una regla que debe cambiar
  junta no debe tener implementaciones independientes en Client y Server.
- **MUST NOT** unificar código solo porque hoy se ve parecido si pertenece a
  dominios o ciclos de cambio diferentes.
- **SHOULD** esperar a tener usos concretos suficientes para identificar el eje
  real de variación. Se puede extraer antes una invariante crítica de seguridad,
  autorización o contrato.
- **MUST NOT** agregar banderas o ramas de un solo consumidor a una abstracción
  que ya diverge. Si dejó de representar un concepto común, se divide.
- En una refactorización de comportamiento equivalente, se agregan o verifican
  pruebas antes de cambiar consumidores; se migra un consumidor a la vez y se
  elimina la implementación vieja solo después de comprobar todos los usos.

## Client

- Las llamadas HTTP **MUST** pasar por `src/api/apiClient.ts` y los servicios
  por dominio de `src/api/`; los componentes no deben reimplementar credenciales,
  timeouts, parseo de JSON ni clasificación de errores.
- La mecánica de estado reutilizable (polling, paginación, suscripciones de
  navegador) **SHOULD** vivir en hooks. Transformaciones puras **SHOULD** ser
  funciones TypeScript normales, no hooks.
- Los componentes en `components/ui/` **MUST NOT** importar modelos de dominio,
  servicios API ni lógica de autenticación. Los componentes de dominio componen
  esos primitives y aplican sus contratos.
- **MUST** preservar autorización en el Server: ocultar o deshabilitar una
  acción en Client nunca constituye un control de acceso.
- TanStack Query no es una dependencia actual ni un requisito de migración.
  Si se adopta para un dominio nuevo, las query options deben co-localizar query
  keys y funciones fetch; no se migran todos los hooks como parte de una
  refactorización ajena.

## Server (Express)

- El transporte **MUST** seguir el patrón Express existente:
  `routes/middlewares -> controllers -> services -> models`. Los controladores
  no duplican reglas de negocio ni realizan acceso directo a MongoDB.
- La autorización de empresa **MUST** reutilizar los middlewares, servicios y
  `companyAuthorizationFacade` existentes. Las operaciones de datos deben
  resolver y comprobar el alcance de empresa en el Server.
- Los servicios de dominio **MUST NOT** leer secretos directamente desde
  `process.env`; deben consumir configuración tipada desde `config/`.
- Las reglas de validación de entradas **SHOULD** tener una fuente Zod
  autoritativa por contrato. Solo se comparten schemas cuando Client y Server
  realmente validan el mismo contrato; validaciones visuales independientes no
  se fusionan por similitud.
- Los mensajes de usuario **MUST** venir de `i18n/es.ts` mediante
  `getServerTexts()`. Los errores temporales se exponen y registran según los
  helpers existentes; no se permiten catches que conviertan fallos en éxito.
- Los errores operacionales **MUST** ser instancias de `Error`, llevar estado
  HTTP/código cuando corresponda y conservar su causa. `AppError` es la clase
  común; `assertOrThrow` y los errores de dominio la usan. El middleware Express
  mantiene el formato HTTP actual.
- Los requisitos de Next.js Route Handlers, Server Actions y un DAL con
  `server-only` **no** sustituyen las rutas Express ni justifican mover la API a
  Next.js. Solo aplican si se introduce deliberadamente una de esas superficies.

## Contratos entre repositorios

- Tipos de request/response, enums y utilidades puras compartidas **SHOULD**
  vivir en SharedTypes. El paquete **MUST NOT** importar `process.env`, MongoDB,
  servicios del Server ni globals del navegador.
- La política de contraseñas es una invariante compartida: su implementación
  vive en `databi-sharedtypes/src/passwordPolicy.ts`; el Server sigue siendo
  autoridad y el Client solo usa la misma función para orientar el formulario.
- En el modo multi-repo actual, una modificación compartida requiere compilar
  el paquete, actualizar los consumidores y ejecutar sus validaciones. Publicar
  una versión npm requiere autorización explícita; un build normal no publica.
- Los schemas Zod **MAY** vivir en SharedTypes si ambas aplicaciones necesitan
  validarlos en runtime. Esto requiere que el contrato tenga una sola fuente y
  que la dependencia compartida sea aceptable; no se convierte automáticamente
  todo `schemas/` del Server en un paquete cliente.

## Brechas existentes que se migran aparte

- Los tipos legados reexportados por SharedTypes todavía incluyen interfaces con
  referencias Mongoose (`ICompany`, `IExternalDb`). No agregar modelos o tipos
  de persistencia nuevos al contrato público; separar DTOs de dominio en un
  [lote de compatibilidad](#migración-gradual-de-dtos-sin-mongoose).
- Los accesos de OAuth y Blob ya se centralizan en `config/runtimeConfig.ts`.
  Variables de entorno de infraestructura (sesión, correo, cifrado, tenant)
  siguen encapsuladas en sus módulos de configuración/utilidad.
- Client y Server tienen validadores Zod separados. Auditar entidad por entidad
  y compartir solo los schemas que sean exactamente el mismo contrato, sin
  forzar una dependencia Zod o una reestructuración de formularios.
- DATABI valida el formato de identificación costarricense con ocho dígitos.
  Client usa `hasCostaRicanIdNumberFormat` de SharedTypes en
  `CompanyBusinessProfileFields` y `fieldValidation`; Server usa el patrón
  compartido en el schema Zod de `schemas/company.ts`. Cada consumidor
  conserva su manejo de espacios y sus mensajes. La regla de teléfono
  sigue siendo independiente y SharedTypes no incorpora Zod.
- La arquitectura de acceso a datos actual usa servicios y modelos Mongoose.
  No se crea un DAL paralelo salvo que resuelva una frontera de autorización o
  de proyección DTO concreta que no cubra el patrón actual.

### Migración gradual de DTOs sin Mongoose

1. **Empezar por el perfil de empresa.** Conservar `CompanyProfileInput`,
   `CompanyBusinessProfileInput` y `CompanySummary`; ya son contratos puros.
   Introducir un DTO de lectura para el perfil en vez de tipar el JSON como
   `ICompany`. La lectura y la edición devuelven un perfil proyectado, no el
   documento completo. El JSON usa `id` en la raíz y el Client admite
   `companyType` numérico o textual en el negocio embebido. Cubrir esa forma
   con pruebas antes de normalizarla. Para la creación, el Client usa
   `CompanySummary` (`id`, `name`) en el servicio y el diálogo. El Server
   mantiene intacto el JSON de `POST /companies` para no romper otros
   consumidores. `GET /companies/:companyId/businesses` devuelve un arreglo
   y el `POST` devuelve la empresa actualizada. El Client reutiliza
   `CompanyProfileResponse['businesses']` para el `GET` y
   `CompanyProfileResponse` para el `POST`. El listado conserva los campos
   adicionales legados y el permiso `company_settings:read`; el Client no
   depende de esos campos adicionales.
2. **Separar las vistas de fuentes de datos.** No derivar el DTO de
   `IExternalDbClient`: hereda `companyId` como `ObjectId` y `auth` como `any`.
   Inventariar por ruta los campos de listado, detalle y creación antes de
   nombrar los DTOs. El Server ya distingue el listado de gestión del listado
   reducido y adjunta `sync`; la creación con tablas añade `syncRunId`. Reusar
   las reglas actuales de serialización y autorización. Probar que la vista
   reducida no obtiene valores de `endpointUrl` ni `auth`, y que las tablas
   serializadas no exponen `importCheckpoints`. No usar el DTO de salida para
   escrituras ni aceptar de él el ámbito de la empresa.
3. **Mantener compatibilidad durante la adopción.** Definir los nuevos DTOs como
   JSON explícito (identificadores `string`, fechas ISO cuando se expongan y
   opcionalidad según la ruta), sin `Document`, `ObjectId` ni herencia de tipos
   legados. Agregar exports sin quitar los existentes y validar primero con un
   paquete local. En Server, proyectar el DTO en la frontera HTTP y mantener los
   tipos de persistencia junto a los modelos. En Client, empezar por el servicio
   API y migrar sus consumidores sin duplicar conversiones en los componentes.
   Cualquier cambio incompatible de respuesta va en un paso separado. Deprecar
   los exports legados solo tras migrar y comprobar sus consumidores; el primer
   lote no elimina el paquete base ni su dependencia transitiva de tipos.

Antes de publicar: comprobar las declaraciones de los DTOs nuevos, comparar
respuestas JSON representativas (incluidos campos ausentes y permisos), y
compilar ambos consumidores con el paquete candidato. La implementación de
los lotes siguientes y la publicación npm requieren autorización por separado.

**Piloto adoptado:** `CompanyProfileResponse` ya se usa para la lectura y edición
del perfil. Conserva `id` en la empresa, `_id` textual en los negocios y la
opcionalidad de los campos legados; no modifica la creación ni el listado
de empresas. Las pruebas HTTP del Server cubren el JSON de lectura y edición,
los permisos de cada operación y la denegación sin sesión o sin membresía.
Client y Server consumen SharedTypes `0.0.123` desde npm bajo el alias
`@ikxvxn/databi-sharedtypes`; no se necesita instalar un paquete local.

**Listado de fuentes adoptado:** `ManagedDataSourceListItem` y
`ReducedDataSourceListItem` describen las dos vistas del listado por empresa.
La vista reducida mantiene `endpointUrl: ""` y `auth: {}` por compatibilidad;
ambas conservan el resumen `sync` y omiten `importCheckpoints`. El Client
consume el contrato desde `src/api/externalDbService.ts`. Los contratos del
listado están incluidos en SharedTypes `0.0.121`.

**Detalle de fuentes:** `GET /external-dbs/:id` devuelve un DTO JSON y
mantiene el permiso `data_source:read` de la empresa propietaria. Comparte la
serialización del listado, pero no agrega `sync` ni recalcula `status`.
El Server importa `DataSourceDetailResponse` directamente de SharedTypes
`0.0.122` publicado en npm.
El Client actual obtiene las fuentes del listado por empresa y no llama esta
ruta.

**Edición de fuentes:** `PUT /external-dbs/:id` devuelve el mismo DTO de salida
que el detalle. El Client lo usa al actualizar la fila en Redux sin reemplazar
el resumen `sync` del listado. El permiso `data_source:update`, el cuerpo de
la solicitud y el registro de actividad no cambian.

**Creación de fuentes:** `POST /external-dbs` devuelve el mismo DTO de salida
que el detalle. `POST /external-dbs/full` devuelve ese DTO con `sync` y
`syncRunId` de la ejecución inicial. El Client conserva ambos campos al crear
la fuente. No cambian el permiso `data_source:create` ni los datos enviados.

**Inventario de tipos legados:** El código del Client no usa directamente
`ICompany`, `IExternalDb`, `IExternalDbClient` ni `IQueryResult`. En el Server
quedan usos de `ICompany` y `IExternalDb` en modelos, servicios y reportes.
`IQueryResult` contiene una fuente persistida; sus consumidores locales son
internos del Server, en el flujo de consultas al proveedor y sincronización.
El paquete público aún reexporta tipos del paquete base. Este inventario
no confirma que se puedan retirar exports publicados.

**Entrada de edición de fuentes:** `PUT /external-dbs/:id` entrega al
servicio el cuerpo validado y proyectado, tipado a partir del schema Zod del
Server en lugar de `Partial<IExternalDb>`. La lista de campos permitidos,
la omisión de `undefined`, el permiso de edición y el JSON de respuesta no
cambian.

**Entrada de creación de fuentes:** `POST /external-dbs` y
`POST /external-dbs/full` usan tipos derivados de los schemas Zod del Server,
sin convertir el cuerpo a `Partial<IExternalDb>`. La empresa propietaria
sigue saliendo de la autorización y no de la proyección del cuerpo. La
creación completa separa las tablas de la configuración antes de persistirla
y conserva la validación de clave única por tabla.

**Entradas de operaciones sobre tablas:** Las rutas para agregar, editar y
actualizar tablas por lote usan los tipos de sus schemas Zod sin convertir
el cuerpo a `ITable`. Se conserva la omisión de `undefined`, la validación de
la clave única y el permiso `data_source:update`. El lote sigue actualizando
por nombre sin reemplazar las tablas que no se enviaron. Las respuestas HTTP
no cambian.

**Respuestas de mutaciones de fuentes:** Las operaciones de tablas usan el
mismo serializador que el detalle de una fuente. La eliminación inmediata
devuelve ese DTO con `200`; si la fuente está bloqueada, la respuesta sigue
siendo `202` con `{ queued: true, message }`. El servicio del Client declara
ambas formas, aunque el flujo de eliminación no lee el cuerpo. No hay
consumidores directos de las cuatro rutas de mutación de tablas en este Client.

**Cierre del lote de compatibilidad:** Se mantienen `ICompany`, `IExternalDb`
y `IQueryResult` para los usos internos identificados en el Server, y los
exports legados de SharedTypes (incluido `IExternalDbClient`) por compatibilidad
con consumidores que no se pueden verificar solo en estos repositorios.
`ITable` también se mantiene: el Client aún lo usa para las tablas que envía
al crear o editar una fuente y para leer el esquema de una tabla. Ese contrato
y la eventual retirada de exports públicos quedan fuera de este lote.

## Refactorizaciones seguras

Para cada lote:

1. Identificar la regla de negocio, quién es su autoridad y todos sus
   consumidores.
2. Añadir o confirmar pruebas que capturen el comportamiento actual.
3. Introducir el helper/contrato común y migrar un consumidor cada vez.
4. Eliminar duplicados muertos solo después de validar los consumidores.
5. Ejecutar los typechecks, pruebas y builds más pequeños que cubran el cambio.
6. Documentar la nueva fuente de verdad y las restricciones que permanezcan.

Las refactorizaciones estructurales **SHOULD** quedar separadas de cambios de
comportamiento. El tamaño de un cambio debe permitir revisar claramente su
alcance y revertirlo sin perder funcionalidad no relacionada.

## Fuera del alcance actual

Este estándar no inicia por sí solo una migración a TanStack Query, Next.js
Route Handlers/Server Actions, una capa DAL nueva ni un monorepo. Esos cambios
requieren un diseño y una aprobación independientes.
