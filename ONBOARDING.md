# 🔎 Onboarding & Análisis del Proyecto — Databi Server

> Radiografía del servidor pensada para que un ingeniero nuevo entienda **qué es cada pieza,
> quién llama a quién, y cómo fluyen los datos**. La guía [CONTRIBUTING.md](CONTRIBUTING.md)
> describe _cómo escribir código_; este documento describe _cómo está construido el sistema hoy_
> e incluye un **plan de estudio** al final.

---

## A. ¿Qué es este servicio?

`DATABI-Server` es una **API REST en Express 5 + TypeScript (ESM)** que actúa como
**plano de control y de datos** de la plataforma Databi. Sus tres responsabilidades centrales son:

1. **Gestión de entidades de negocio** — compañías (`Company`), negocios (`Business`),
   usuarios (`User`) y fuentes de datos externas (`ExternalDb`).
2. **Sincronización de datos externos** — extrae datos de orígenes externos
   (hoy: _QuickBooks Desktop_) y los materializa en colecciones MongoDB dinámicas.
3. **Servir esos datos** — expone los datos sincronizados de forma paginada,
   filtrable y ordenable al frontend.

El servidor se ejecuta **directamente desde TypeScript** con `tsx watch` (sin paso de build
en desarrollo). Esto es posible por la configuración `allowImportingTsExtensions` + ESM
(`"module": "nodenext"`), por eso los imports usan extensión explícita `.ts`.

---

## B. Stack y dependencias clave (`package.json`)

| Librería                     | Rol en el proyecto                                                     | Dónde se ve                                                                                    |
| ---------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `express@5`                  | Framework HTTP, routing y middlewares                                  | [app.ts](app.ts), `routes/*`                                                                   |
| `mongoose@8`                 | ODM de MongoDB (schemas, modelos, transacciones)                       | `models/*`, `services/*`                                                                       |
| `@ikxvxn/databi-sharedtypes` | **Contrato de tipos compartido** con el frontend                       | Casi todos los archivos                                                                        |
| `axios`                      | Cliente HTTP hacia los orígenes externos (QuickBooks)                  | [externalDbHelpers/quickBooksDesktopHandler.ts](externalDbHelpers/quickBooksDesktopHandler.ts) |
| `bcrypt`                     | Hash de contraseñas (login local)                                      | [services/authService.ts](services/authService.ts), [models/userModel.ts](models/userModel.ts) |
| `google-auth-library`        | OAuth con Google                                                       | [services/authService.ts](services/authService.ts)                                             |
| `cookie-parser`              | Lee la cookie de sesión                                                | [app.ts](app.ts), [controllers/authController.ts](controllers/authController.ts)               |
| `cors`                       | Permite el origen del frontend con credenciales                        | [app.ts](app.ts)                                                                               |
| `p-limit`                    | Limita la concurrencia de la sincronización                            | [externalDbHelpers/externalDbGenericMaster.ts](externalDbHelpers/externalDbGenericMaster.ts)   |
| `dotenv`                     | Carga variables de entorno                                             | [app.ts](app.ts)                                                                               |
| `cron`                       | Declarada en dependencias, **aún no cableada** (ver §I, observaciones) | —                                                                                              |
| `tsx` (dev)                  | Ejecuta TS directamente con watch                                      | script `dev`                                                                                   |

> **Nota sobre el script `predev`:** antes de cada `npm run dev` se ejecuta
> `npm install @ikxvxn/databi-sharedtypes@latest`. Es decir, **la librería compartida se
> actualiza automáticamente a la última versión publicada en cada arranque de desarrollo**.
> Si un tipo cambia upstream, lo notarás como un error de compilación al levantar el server.

---

## C. La librería compartida `@ikxvxn/databi-sharedtypes`

Es el **único contrato común entre frontend y backend**. El servidor casi siempre la importa
como _type-only_ (`import type { ... }`), salvo los enums y constantes que se usan en runtime.
De ella provienen:

- **Interfaces de dominio:** `ICompany`, `IBusiness`, `IExternalDb`, `ITable`, `IParam`,
  `IQueryResult`, `IProvincia`, `ICanton`, `IDistrito`.
- **Enums (runtime):** `TypeOfOriginEnum`, `DataSourceStatusEnum`, `SyncModeEnum`,
  `AutomaticSyncModeEnum`, `CompanyTypeEnum`, `AuthProvider`.
- **Payloads de auth:** `LocalLoginPayload`, `RegisterPayload`, `AuthSession`.
- **Paginación:** `IPaginatedRequest`, `IPaginationInfo`, `IPaginatedResponse`,
  `ITableDataRequest`, y constantes `MAX_PAGE_SIZE`, `DEFAULT_PAGE_SIZE`.

**Idea clave:** los schemas de Mongoose (`models/*`) implementan estas interfaces, y los
controllers tipan sus payloads con ellas. Así, un cambio de forma de datos se propaga como
error de tipos en todo el árbol. **No definas tipos de dominio localmente: búscalos primero en
la librería compartida.**

---

## D. Estructura por capas y "quién llama a quién"

El flujo de una petición siempre es el mismo:

```
HTTP Request
   │
   ▼
routes/routes.js ──► routes/<dominio>Routes.ts   (define la URL y el verbo)
   │
   ▼
controllers/<dominio>Controller.ts               (asyncHandler + assertOrThrow + extractParams)
   │   • Solo orquesta request/response
   │   • NO contiene lógica de negocio
   ▼
services/<dominio>Service.ts                      (lógica de negocio, transacciones, validaciones)
   │
   ▼
models/<Entidad>Model.ts                          (schema Mongoose + middlewares)
   │
   ▼
MongoDB
```

Reglas observadas en el código:

- **Controllers delgados:** validan presencia de parámetros con `assertOrThrow`, extraen datos
  con `extractParams`, llaman al service y responden. Nada más.
- **Services gruesos:** aquí viven transacciones (`session.withTransaction`), updates atómicos
  (`findOneAndUpdate`), y las reglas de negocio.
- **Models con comportamiento:** los schemas montan middlewares (`pre('save')`,
  `pre('findOneAndUpdate')`) para encriptar, y `toJSON` para desencriptar/transformar al leer.

---

## E. Mapa de endpoints

Montaje principal en [routes/routes.js](routes/routes.js):

| Prefijo                  | Router                                                   | Dominio                              |
| ------------------------ | -------------------------------------------------------- | ------------------------------------ |
| `/auth`                  | [routes/authRoutes.ts](routes/authRoutes.ts)             | Autenticación                        |
| `/geo`                   | [routes/geoRoutes.ts](routes/geoRoutes.ts)               | Datos geográficos (Costa Rica)       |
| `/companies`             | [routes/companyRoutes.ts](routes/companyRoutes.ts)       | Compañías y negocios                 |
| `/external-dbs`          | [routes/externalDbRoutes.ts](routes/externalDbRoutes.ts) | Fuentes de datos externas            |
| `/table-data`            | [routes/tableDataRoutes.ts](routes/tableDataRoutes.ts)   | Lectura de datos sincronizados       |
| `/items`, `/demo-object` | inline en routes.js                                      | **Demo/legacy** (datos de `data.js`) |

Endpoints concretos:

**Auth** — `GET /auth/google/start`, `GET /auth/google/callback`, `POST /auth/login`,
`GET /auth/session`, `POST /auth/logout`, `POST /auth/register`.

**Geo** — `GET /geo/provincias`, `GET /geo/provincias/:idProvincia/cantones`,
`GET /geo/cantones/:idCanton/distritos`, `POST /geo/sync`.

**Companies** — `POST /companies/by-ids`, `GET /companies/:id`, `POST /companies`,
`PUT /companies/:id`, `DELETE /companies/:id`,
`POST /companies/:companyId/businesses`, `DELETE /companies/:companyId/businesses/:businessId`,
`GET /companies/:companyId/businesses`, `GET /companies/:companyId/external-dbs`.

**External DBs** — `GET /external-dbs/pingByDbURL`, `GET /external-dbs/:id`,
`POST /external-dbs`, `POST /external-dbs/full` (DB + tablas en una transacción),
`PUT /external-dbs/:id`, `DELETE /external-dbs/:id`,
`POST /external-dbs/:externalDbId/tables`,
`PUT /external-dbs/:externalDbId/tables/:tableName`,
`DELETE /external-dbs/:externalDbId/tables/:tableName`.

**Table data** — `GET /table-data/:externalDbId/:tableName` (paginado/orden/búsqueda),
`GET /table-data/:externalDbId/:tableName/schema`,
`GET /table-data/:externalDbId/:tableName/columns`.

---

## F. Interacción con MongoDB (hay **tres** maneras)

1. **Conexión primaria (default).** [app.ts](app.ts) hace `mongoose.connect(MONGO_URI)`.
   Sobre esta conexión viven los modelos fijos: `Company`, `ExternalDb`, `User`.

2. **Conexión secundaria GEO_CR.** El módulo geográfico usa una **conexión aparte**
   gestionada por el singleton [utils/multiDbManager.ts](utils/multiDbManager.ts)
   (`GEO_MONGO_URI`). `MultiDbManager` mantiene un `Map<dbName, Connection>` y registra
   modelos por conexión. Se inicializa en `initGeoDb()` al arrancar. Está diseñado para
   crecer hacia "bases por cliente" en el futuro.

3. **Colecciones dinámicas (datos sincronizados).** Cada tabla de cada fuente externa se
   materializa en su propia colección con el patrón de nombre
   `${sanitizeName(tableName)}_${dbId}`. El singleton
   [utils/dynamicModelRegistry.ts](utils/dynamicModelRegistry.ts) construye el schema en
   caliente a partir de `table.params` (mapeando tipos a tipos Mongoose) y **cachea** el modelo
   bajo la clave `Dyn_<colección>`. La lectura paginada de estos datos la hace
   [services/tableDataService.ts](services/tableDataService.ts).

Patrones transversales de Mongo en el repo:

- **Transacciones** (`session.withTransaction`) para operaciones multi-documento
  (p.ej. crear `ExternalDb` + tablas + asociarla a la compañía).
- **Upserts en bloque** (`bulkWrite` con `updateOne`/`upsert`) en la sincronización incremental.
- **Encriptación en escritura / desencriptación en lectura** vía middlewares de schema y `toJSON`.
- **`_id` → `id`** y enums numéricos → string en las respuestas, vía `externalBdTransformer`.

---

## G. El motor de sincronización (el corazón del sistema)

Archivo central: [externalDbHelpers/externalDbGenericMaster.ts](externalDbHelpers/externalDbGenericMaster.ts).

```
app.listen() ──► syncAllDatabases()
                     │  ExternalDb.find()  → todas las fuentes
                     │  p-limit(N) por fuente
                     ▼
                 syncSingleDB(db)
                     │  1. SyncLockManager.tryLock(dbId)        (evita solapes)
                     │  2. ¿DeletionQueue.isQueued? → borra y aborta
                     │  3. getOriginHandler(db.typeOfOrigin)    (Strategy)
                     │  4. p-limit por tabla → processTable()
                     ▼
                 processTable(table)
                     │  collectionName = registry.getCollectionName(table, dbId)
                     │  DynModel = getDynamicModel(collectionName, table.params)
                     ▼
                 performSync()  (bucle de paginación con pageToken)
                     │  result = handler.syncTable(db, table, pageToken)
                     │  primera vez  → insertMany
                     │  siguientes   → bulkWrite (upsert por clave única)
                     │  actualiza table.lastSync / initiallySynced
```

El **patrón Strategy** vive en
[externalDbHelpers/originStrategyHandlers.ts](externalDbHelpers/originStrategyHandlers.ts):
un `Record<TypeOfOrigin, OriginHandler>` mapea cada tipo de origen a su handler. Hoy el único
implementado es
[externalDbHelpers/quickBooksDesktopHandler.ts](externalDbHelpers/quickBooksDesktopHandler.ts),
que genera SQL (`generateSQL`) y hace `axios.post(<endpoint>/execute)` contra el agente externo.
**Para añadir un nuevo origen, implementas `OriginHandler` y lo registras en el map; nada más cambia.**

Singletons de soporte: `SyncLockManager` (locks por `dbId`), `DeletionQueue` (borrados diferidos
mientras hay sync en curso), `DynamicModelRegistry` (modelos dinámicos), `MultiDbManager` (conexiones).

---

## H. Autenticación (cómo funciona la sesión)

- La sesión es una **cookie httpOnly** (`databi_session` por defecto) que contiene el
  `AuthSession` serializado en JSON, con TTL de 7 días. **No hay store de sesión en servidor**:
  el estado vive en la cookie. Ver [controllers/authController.ts](controllers/authController.ts).
- Dos vías de login: **Google OAuth** (`google-auth-library`) y **local** (email + `bcrypt`).
- `registerOwnerFlow` crea la compañía/negocio + usuario dueño en el alta.
- La validez se comprueba leyendo y parseando la cookie (`getSessionFromCookie`), incluyendo la
  expiración (`expiresAt`).

---

## I. Piezas transversales y observaciones

**Utilidades (`utils/`):**

- [errorHandlerUtils.ts](utils/errorHandlerUtils.ts) — `asyncHandler`, `assertOrThrow` (la base del manejo de errores).
- [encryptationUtils.ts](utils/encryptationUtils.ts) — AES-256-CBC con claves de entorno.
- [paramUtils.ts](utils/paramUtils.ts) — `extractParams` unifica `query` + `body`.
- [dbUtils.ts](utils/dbUtils.ts) — `generateSQL`, `getUniqueKeyField`, `computePageMaxTs`, `getDynamicModel`.
- [modelUtils.ts](utils/modelUtils.ts) — transformers/sanitizers de schema.
- [sanitizeUtils.ts](utils/sanitizeUtils.ts) — `sanitizeName` (nombres de colección seguros).

**i18n:** [i18n/index.ts](i18n/index.ts) expone `getServerTexts(lang)`. Hoy solo existe `es`.
El idioma se resuelve por header `Accept-Language` en un middleware de [app.ts](app.ts).

**Observaciones para tener en el radar (no son tareas, solo contexto):**

- `cron` está en `dependencies` pero **no se importa en ningún `.ts`**: la sincronización hoy se
  dispara **una sola vez al arrancar** (`syncAllDatabases()` en `app.listen`). La sincronización
  periódica parece estar pendiente de cablear.
- Conviven archivos `.js` heredados/demo (`data.js`, `routes/routes.js`, `controllers/users.js`,
  `models/users.js`, `testVariables.js`) con el código `.ts` real. Los endpoints `/items` y
  `/demo-object` son de demostración.
- El motor de sync tiene `TODO`s explícitos alrededor del flujo de borrado (`DeletionQueue`).

---

# 🎓 Plan de estudio sugerido

Un recorrido incremental para dominar el proyecto. Cada fase termina con un objetivo verificable.

### Fase 0 — Levantar el entorno (½ día)

1. Crea tu `.env` con: `MONGO_URI`, `GEO_MONGO_URI`, `ENCRYPTION_KEY`, `ENCRYPTION_IV`,
   `FRONTEND_BASE_URL`, variables `SESSION_COOKIE_*`, credenciales de Google OAuth y `PORT`.
   (Busca su uso con una búsqueda de `process.env` para obtener la lista completa.)
2. `npm install` y `npm run dev`. Confirma en consola: "Conexión a MongoDB exitosa",
   "[Geographic] Conexión a GEO_CR inicializada" y el arranque del sync global.
3. **Objetivo:** el servidor levanta y responde `GET /geo/provincias`.

### Fase 1 — El esqueleto HTTP (1 día)

1. Lee [app.ts](app.ts) de arriba a abajo: middlewares, orden, error handler global.
2. Sigue una petición simple: [routes/routes.js](routes/routes.js) →
   [routes/geoRoutes.ts](routes/geoRoutes.ts) →
   [controllers/geoController.ts](controllers/geoController.ts) →
   [services/geoQueryService.ts](services/geoQueryService.ts).
3. **Objetivo:** dibuja en papel el flujo Request→Route→Controller→Service→Model para `/geo`.

### Fase 2 — Patrones base (1 día)

1. Estudia [utils/errorHandlerUtils.ts](utils/errorHandlerUtils.ts) (`asyncHandler`,
   `assertOrThrow`) y [utils/paramUtils.ts](utils/paramUtils.ts) (`extractParams`).
2. Revisa cómo un controller "delgado" usa ambos en
   [controllers/companyController.ts](controllers/companyController.ts).
3. **Objetivo:** explica por qué los controllers no necesitan `try/catch`.

### Fase 3 — Modelos y MongoDB (1–2 días)

1. Lee los tres schemas fijos: [models/companyModel.ts](models/companyModel.ts),
   [models/externalDbModel.ts](models/externalDbModel.ts),
   [models/userModel.ts](models/userModel.ts). Fíjate en `toJSON`, `pre('save')` y los enums.
2. Entiende la encriptación: [utils/encryptationUtils.ts](utils/encryptationUtils.ts) +
   middlewares de `ExternalDbSchema`.
3. Estudia las transacciones en [services/externalDbService.ts](services/externalDbService.ts)
   (`createExternalDbWithTables`).
4. **Objetivo:** traza el ciclo completo encriptar-al-guardar / desencriptar-al-leer de `endpointUrl`.

### Fase 4 — Multi-DB y modelos dinámicos (1–2 días)

1. Lee [utils/multiDbManager.ts](utils/multiDbManager.ts) y
   [models/Geographic.ts](models/Geographic.ts): conexión secundaria GEO_CR.
2. Lee [utils/dynamicModelRegistry.ts](utils/dynamicModelRegistry.ts): cómo se construye un
   schema a partir de `table.params` y cómo se nombran las colecciones.
3. **Objetivo:** explica las **tres** formas en que el proyecto habla con MongoDB (§F).

### Fase 5 — El motor de sincronización (2–3 días, el núcleo)

1. Lee completo [externalDbHelpers/externalDbGenericMaster.ts](externalDbHelpers/externalDbGenericMaster.ts).
2. Entiende el patrón Strategy:
   [externalDbHelpers/originStrategyHandlers.ts](externalDbHelpers/originStrategyHandlers.ts) +
   [externalDbHelpers/quickBooksDesktopHandler.ts](externalDbHelpers/quickBooksDesktopHandler.ts).
3. Estudia los singletons de concurrencia: [utils/syncLockManager.ts](utils/syncLockManager.ts),
   [utils/deletionQueue.ts](utils/deletionQueue.ts), y el uso de `p-limit`.
4. **Objetivo:** describe el flujo `syncAllDatabases → syncSingleDB → processTable → performSync`
   y dónde encaja la paginación incremental (`pageToken`, `lastSync`, `initiallySynced`).

### Fase 6 — Servir los datos y auth (1–2 días)

1. Lee [services/tableDataService.ts](services/tableDataService.ts): paginación, búsqueda y orden
   sobre colecciones dinámicas.
2. Lee el flujo de auth completo: [controllers/authController.ts](controllers/authController.ts)
   - [services/authService.ts](services/authService.ts) (cookie, Google, bcrypt).
3. **Objetivo:** explica cómo viaja la sesión sin store en servidor.

### Fase 7 — Ejercicio de integración (1 día)

Implementa (en una rama de práctica) un **nuevo `OriginHandler` simulado** (por ejemplo
"mock_origin" que devuelve datos fijos), regístralo en el map de Strategy, crea una `ExternalDb`
de ese tipo con `POST /external-dbs/full` y observa cómo se materializa su colección dinámica y
se lee vía `/table-data/...`. Revisa el **Checklist de PR** de [CONTRIBUTING.md](CONTRIBUTING.md)
antes de "abrir" tu PR.

### Cómo estudiar con eficacia

- Mantén abierto el **mapa de endpoints (§E)** y el **diagrama del motor (§G)** como referencia.
- Usa "Ir a definición" para saltar de un type compartido a su uso real.
- Cuando dudes de un tipo, búscalo primero en `@ikxvxn/databi-sharedtypes`.
- Lee siempre en el orden de las capas: **Route → Controller → Service → Model**.
