# 🧭 Onboarding & Guía de Estudio — Databi App

Bienvenido/a al proyecto. Este documento te ayuda a **entender el proyecto en
profundidad** con un análisis de arquitectura y un plan de estudio progresivo.

> ¿Solo quieres levantar el proyecto? Ve a [`SETUP.md`](./SETUP.md).
> Para convenciones de código y checklist de PR, ve a
> [`CONTRIBUTING.md`](./CONTRIBUTING.md).

---

## 1. Mapa mental del proyecto (resumen de 1 minuto)

```
Next.js (App Router) + React 19 + Redux Toolkit + Tailwind/shadcn
        │
        ├─ NO toca Mongo directamente
        ├─ Habla con un backend Express vía apiFetch (cookie HttpOnly)
        └─ Comparte tipos/enums con el backend vía @ikxvxn/databi-sharedtypes
```

Stack principal (de [`package.json`](./package.json)):

| Área           | Librería                                                                            |
| -------------- | ----------------------------------------------------------------------------------- |
| Framework      | `next` 15.5, `react` 19                                                             |
| Estado         | `@reduxjs/toolkit`, `react-redux`                                                   |
| UI             | Radix UI + `class-variance-authority` (shadcn/ui), `lucide-react`, `tailwind-merge` |
| Gráficos       | `recharts`                                                                          |
| Validación     | `zod`                                                                               |
| Notificaciones | `sonner` (toasts)                                                                   |
| Contrato API   | `@ikxvxn/databi-sharedtypes`                                                        |

---

## 2. Análisis de Arquitectura

> Esta sección documenta **cómo encajan las piezas** del proyecto. Sirve como mapa
> mental para entender qué llama a qué.

### 2.1. Visión general

`databi-app` es un cliente **Next.js 15 (App Router) + React 19** que **no habla
directamente con MongoDB**. Toda la persistencia ocurre en un **backend Express
separado** (por defecto `http://localhost:3001`, configurable vía
`NEXT_PUBLIC_API_URL`). El cliente:

1. Renderiza la UI (dashboard, modales, visor de datos).
2. Mantiene estado global con **Redux Toolkit**.
3. Llama al backend mediante una capa de **servicios** (`src/api/*`) que
   envuelven un único `apiFetch`.
4. Comparte **tipos y enums** con el backend a través del paquete npm
   `@ikxvxn/databi-sharedtypes`.

```
┌──────────────────────────────────────────────────────────────┐
│                      Navegador (Cliente)                       │
│                                                                │
│  Páginas (app/)  ──►  Hooks  ──►  Redux (store/)               │
│        │                │             │                        │
│        └────────────────┴─────────────┘                        │
│                         │                                      │
│                  Servicios (api/*Service.ts)                   │
│                         │                                      │
│                   apiClient.ts (apiFetch)                      │
└──────────────────────────│───────────────────────────────────┘
                          │  fetch + cookie HttpOnly (credentials: include)
                          ▼
┌──────────────────────────────────────────────────────────────┐
│           Backend Express  (NEXT_PUBLIC_API_URL)               │
│   /auth  /companies  /external-dbs  /table-data  /geo          │
│                         │                                      │
│                         ▼                                      │
│                      MongoDB                                   │
└──────────────────────────────────────────────────────────────┘
```

**Punto clave:** el cliente nunca importa un driver de Mongo. Trabaja con
documentos ya serializados (p.ej. `IExternalDbClient`, donde el `_id` de Mongo
llega como `id: string`). El acoplamiento con la base se da **solo a través de
los tipos compartidos**.

### 2.2. Capa de red — cómo se llama al backend

Todo pasa por [`src/api/apiClient.ts`](./src/api/apiClient.ts):

- `apiFetch<T>(endpoint, options)` antepone `API_URL`, fuerza
  `credentials: 'include'` (envía la cookie de sesión HttpOnly), añade
  `Content-Type` y `Accept-Language`, y normaliza errores en un `throw new Error`.
- Cada archivo `*Service.ts` expone funciones de dominio que **solo** construyen
  el endpoint + payload y delegan en `apiFetch`. No contienen lógica de UI.

| Servicio               | Responsabilidad                                | Endpoints base    |
| ---------------------- | ---------------------------------------------- | ----------------- |
| `authService.ts`       | Login local/Google, sesión, logout, registro   | `/auth/*`         |
| `companyService.ts`    | Empresas y negocios (businesses)               | `/companies/*`    |
| `externalDbService.ts` | CRUD de fuentes de datos + ping de conexión    | `/external-dbs/*` |
| `tableDataService.ts`  | Datos paginados, esquema y columnas de tablas  | `/table-data/*`   |
| `geoService.ts`        | Provincias / cantones / distritos (Costa Rica) | `/geo/*`          |
| `reportServices.ts`    | Placeholder de facturas (en construcción)      | `items/*`         |

Las rutas concretas están **centralizadas** en [`src/config/api.ts`](./src/config/api.ts),
nunca hardcodeadas en los servicios.

### 2.3. Flujo de autenticación

```
login/page.tsx ──► authService.loginLocal()/startGoogleLogin()
        │                       │
        │                       └─► backend setea cookie HttpOnly "databi_session"
        ▼
middleware.ts (src/middleware.ts)
   · Rutas públicas: /login, /auth/*
   · Resto: exige la cookie de sesión; si falta → redirect /login
        │
        ▼
authSlice (store/authSlice.ts)  ── setSession / selectedCompanyId
```

El `middleware.ts` **solo comprueba la existencia de la cookie** para evitar
flashes de contenido privado; la validación real la hace el backend en cada
request. La sesión activa se recupera con `authService.getSession()`.

### 2.4. Estado global (Redux)

El store ([`store/store.ts`](./src/store/store.ts)) combina 6 slices:

| Slice              | Qué guarda                                         | Async thunks          |
| ------------------ | -------------------------------------------------- | --------------------- |
| `authSlice`        | Sesión y empresa seleccionada                      | — (síncrono)          |
| `dataSourceSlice`  | Lista de fuentes de datos + selectors normalizados | `fetchDataSources`    |
| `mappingsSlice`    | Mapeos de campos del modal de fuente de datos      | —                     |
| `tableViewerSlice` | Estado del visor de datos                          | (ver hooks del visor) |
| `geoSlice`         | Catálogo geográfico cacheado                       | (ver `geoService`)    |
| `invoiceSlice`     | Facturas (placeholder)                             | —                     |

Patrones obligatorios: `createSlice` + `createAsyncThunk`, selectors derivados
con `createSelector`, y acceso **siempre** vía los hooks tipados
[`useAppDispatch` / `useAppSelector`](./src/hooks/useStore.ts).

> Nota: `dataSourceSlice.fetchDataSources` mezcla la respuesta real del backend
> con `mockDataSources` ([`src/mockups/dataSources.ts`](./src/mockups/dataSources.ts)).
> Es un dato a tener presente al depurar la lista de fuentes.

### 2.5. La librería compartida `@ikxvxn/databi-sharedtypes`

Es el **contrato** entre cliente y backend. Se reinstala a la última versión
**antes de cada `npm run dev`** mediante el script `predev` de `package.json`:

```json
"predev": "npm install @ikxvxn/databi-sharedtypes@latest"
```

Aporta tres cosas:

1. **Interfaces de dominio** — `IExternalDbClient`, `ITable`, `IBusiness`,
   `ICompany`, `IProvincia`, `IPaginatedResponse`, `ITableDataRequest`,
   `AuthSession`, etc. Reflejan los documentos de Mongo tal como los expone el
   backend.
2. **Enums numéricos** — `DataSourceStatusEnum`, `TypeOfOriginEnum`,
   `SyncModeEnum`. Se usan internamente como números y se convierten con
   `toEnumValue` / `toEnumKey` ([`src/lib/utils.ts`](./src/lib/utils.ts)).
3. **Datos de configuración** — `defaultTablesByExternalDb`, consumido por
   [`useTablesFromShared`](./src/hooks/useTablesFromShared.ts) para sugerir las
   tablas/campos disponibles por tipo de origen sin tener que consultar al
   backend.

### 2.6. Flujo estrella: modal de Fuente de Datos

El componente más complejo es [`DataSourceModal.tsx`](./src/components/appModals/DataSourceModal.tsx).
Orquesta un asistente de 4–5 pasos apoyándose en muchos hooks de una sola
responsabilidad:

```
DataSourceModal
 ├─ useModalFormState     · estado del formulario (status, tablas, sync…)
 ├─ useTablesFromShared   · tablas sugeridas desde la librería compartida
 ├─ useMappings           · mapeos de campos (Redux: mappingsSlice)
 ├─ useStepActivation     · qué pasos están habilitados
 ├─ useEditDataPrefill    · precarga datos en modo Edit
 ├─ useSaveDataSource     · POST /external-dbs/full (crear)
 ├─ useUpdateDataSource   · PUT /external-dbs/:id (editar)
 └─ useHasChanges         · detecta cambios para habilitar "Guardar"

 Pasos (dataSourceModalComponents/):
   StepConnection → StepTables → StepMapping → StepSync → StepLog
```

Reglas de negocio relevantes: reset total al cerrar, transición Create→Edit tras
guardar, bloqueo de tablas en modo Edit, y ping de conexión vía `pingExternalDb`
antes de habilitar pasos posteriores.

### 2.7. Visor de datos

[`visor-datos/page.tsx`](<./src/app/(dashboard)/visor-datos/page.tsx>) permite
explorar los datos reales de una tabla. Selecciona fuente + tabla y delega en
`useTableViewer`, que pagina contra `tableDataService.fetchTableData`
(`/table-data/:externalDbId/:tableName`). El tamaño de página se calcula con
`useDynamicPageSize` según el alto disponible.

### 2.8. Internacionalización

Todo texto visible vive en [`src/i18n/es.ts`](./src/i18n/index.ts) y se accede
con `getLocaleTexts()`. El idioma se fija con `NEXT_PUBLIC_DEFAULT_LANG`
(default `es`). No hay textos literales en componentes.

---

## 3. Plan de estudio progresivo

Está pensado para recorrerse **en orden**. Cada etapa tiene archivos a leer y un
objetivo de comprensión. Marca cada casilla al terminar.

### Etapa 0 — Contexto (≈ lectura)

- [ ] Lee [`SETUP.md`](./SETUP.md) y levanta el proyecto.
- [ ] Lee la sección _2. Análisis de Arquitectura_ de este documento.
- [ ] Hojea [`CONTRIBUTING.md`](./CONTRIBUTING.md) para conocer las convenciones.

**Objetivo:** entender que es un cliente Next.js que delega persistencia en un
backend Express y comparte tipos con él.

### Etapa 1 — Esqueleto y arranque

Archivos:

- [`package.json`](./package.json) — scripts, dependencias, el truco de `predev`.
- [`next.config.ts`](./next.config.ts), [`tsconfig.json`](./tsconfig.json) — alias `@/* → src/*`.
- [`src/app/layout.tsx`](./src/app/layout.tsx) — layout raíz + `ReduxProvider` + `Toaster`.
- [`src/app/ReduxProvider.tsx`](./src/app/ReduxProvider.tsx) — montaje del store.
- [`src/app/page.tsx`](./src/app/page.tsx) — redirección a `/inicio`.

**Objetivo:** saber cómo arranca la app y dónde se monta el estado global.

### Etapa 2 — Routing y autenticación

Archivos:

- [`src/middleware.ts`](./src/middleware.ts) — protección de rutas por cookie.
- [`src/app/login/page.tsx`](./src/app/login/page.tsx) y `src/components/login/*`.
- [`src/api/authService.ts`](./src/api/authService.ts) — login local/Google, sesión, logout.
- [`src/store/authSlice.ts`](./src/store/authSlice.ts) — sesión + empresa seleccionada.

**Objetivo:** trazar el flujo "no estoy logueado → /login → cookie → acceso al
dashboard". Pregúntate: ¿qué valida el middleware y qué valida el backend?

### Etapa 3 — Capa de red (cómo se llama a la API)

Archivos:

- [`src/api/apiClient.ts`](./src/api/apiClient.ts) — `apiFetch` (¡el corazón!).
- [`src/config/api.ts`](./src/config/api.ts) — todas las rutas centralizadas.
- Recorre los demás servicios:
  [`companyService.ts`](./src/api/companyService.ts),
  [`externalDbService.ts`](./src/api/externalDbService.ts),
  [`tableDataService.ts`](./src/api/tableDataService.ts),
  [`geoService.ts`](./src/api/geoService.ts).

**Ejercicio:** elige un endpoint (p.ej. `GET /external-dbs`) y sigue la cadena
`componente → hook → thunk/servicio → apiFetch → backend`.

**Objetivo:** entender que ningún componente hace `fetch` directo; todo pasa por
servicios + `apiFetch`.

### Etapa 4 — Estado global (Redux)

Archivos:

- [`src/store/store.ts`](./src/store/store.ts) — combinación de slices.
- [`src/hooks/useStore.ts`](./src/hooks/useStore.ts) — `useAppDispatch` / `useAppSelector`.
- [`src/store/dataSourceSlice.ts`](./src/store/dataSourceSlice.ts) — el slice más
  representativo (thunk + selectors derivados + mockups).
- Hojea `mappingsSlice.ts`, `tableViewerSlice.ts`, `geoSlice.ts`.

**Objetivo:** dominar el patrón `createSlice` + `createAsyncThunk` +
`createSelector` que se repite en todo el proyecto.

### Etapa 5 — La librería compartida y los enums

Archivos:

- [`src/lib/utils.ts`](./src/lib/utils.ts) — `cn`, `toEnumValue`, `toEnumKey`,
  `createEnumMap`, `buildQueryString`.
- [`src/config/origins.ts`](./src/config/origins.ts) — mapa de tipos de origen.
- [`src/hooks/useTablesFromShared.ts`](./src/hooks/useTablesFromShared.ts) —
  consume `defaultTablesByExternalDb` del paquete compartido.
- Explora los tipos importados desde `@ikxvxn/databi-sharedtypes` en
  `node_modules/@ikxvxn/databi-sharedtypes` (interfaces `I*`, enums `*Enum`).

**Objetivo:** entender que `@ikxvxn/databi-sharedtypes` es el **contrato** con el
backend (tipos + enums + datos de configuración), y por qué se reinstala en cada
`dev`. Interioriza el patrón enum-número-interno / string-en-UI.

### Etapa 6 — Páginas del dashboard

Archivos:

- [`src/app/(dashboard)/layout.tsx`](<./src/app/(dashboard)/layout.tsx>) — sidebar + header.
- [`src/app/(dashboard)/inicio/page.tsx`](<./src/app/(dashboard)/inicio/page.tsx>) — dashboard con charts y cards.
- [`src/app/(dashboard)/visor-datos/page.tsx`](<./src/app/(dashboard)/visor-datos/page.tsx>) — visor de datos paginado.
- `src/app/(dashboard)/centro-de-ajustes/` — ajustes.
- `src/components/sideBar/*` — navegación.

**Objetivo:** ver cómo las páginas combinan hooks + slices + componentes UI.

### Etapa 7 — El flujo estrella: modal de Fuente de Datos

Es la pieza más compleja; déjala para cuando domines lo anterior.

Archivos:

- [`src/components/appModals/DataSourceModal.tsx`](./src/components/appModals/DataSourceModal.tsx) — orquestador.
- `src/components/appModals/dataSourceModalComponents/Step*.tsx` — los pasos.
- Hooks asociados: `useModalFormState`, `useMappings`, `useStepActivation`,
  `useEditDataPrefill`, `useSaveDataSource`, `useUpdateDataSource`, `useHasChanges`.
- Validadores: [`src/app/validators/`](./src/app/validators) (`connectionValidation.ts`,
  `mappingValidation.ts`, etc.).

**Ejercicio:** dibuja el diagrama de estados del asistente:
`Connection → Tables → Mapping → Sync → Log`, y anota qué hook gobierna cada paso
y qué reglas aplican (reset al cerrar, Create→Edit, bloqueo en Edit).

**Objetivo:** entender la composición de hooks de responsabilidad única y el
flujo crear/editar una fuente de datos contra `/external-dbs`.

### Etapa 8 — i18n, UI base y utilidades transversales

Archivos:

- [`src/i18n/index.ts`](./src/i18n/index.ts) y `src/i18n/es.ts` — textos.
- `src/components/ui/*` — primitivos shadcn/Radix (botón, dialog, sidebar…).
- `src/components/databi/*` — componentes de marca reutilizables.

**Objetivo:** saber dónde añadir textos y qué componentes base reutilizar.

---

## 4. Ejercicios para fijar conocimiento

Cuando completes el plan, intenta resolver estos retos (no hace falta mergear):

1. **Trazado end-to-end:** documenta, archivo por archivo, qué ocurre desde que
   el usuario abre `/visor-datos` hasta que ve datos de una tabla en pantalla.
2. **Nuevo campo:** ¿qué archivos tocarías para añadir un nuevo atributo a una
   fuente de datos? (pista: tipo compartido → servicio → slice → modal → i18n).
3. **Nuevo endpoint:** añade un servicio nuevo en `src/api/` siguiendo el patrón
   de `apiFetch` + ruta en `config/api.ts`.
4. **Enum nuevo:** practica `toEnumValue`/`toEnumKey` añadiendo una opción a un
   select alimentado por un enum compartido.

---

## 5. Glosario rápido

| Término                           | Significado                                                     |
| --------------------------------- | --------------------------------------------------------------- |
| **Fuente de datos / External DB** | Conexión a una base externa del cliente (`IExternalDbClient`).  |
| **Shared types**                  | Paquete `@ikxvxn/databi-sharedtypes`: contrato cliente↔backend. |
| **Mappings**                      | Mapeo de campos de una tabla externa a campos internos.         |
| **Origin / TypeOfOrigin**         | Tipo de la fuente de datos (enum numérico).                     |
| **Sync mode**                     | Estrategia de sincronización de la fuente (manual/automática).  |
| **Visor de datos**                | Página que pagina y muestra los datos reales de una tabla.      |

---

## 6. Dónde pedir ayuda / siguientes pasos

- Cómo levantar el proyecto → [`SETUP.md`](./SETUP.md).
- Convenciones de código y checklist de PR → [`CONTRIBUTING.md`](./CONTRIBUTING.md).
- Requisitos de login → [`login_requirements.md`](./login_requirements.md).
- Documentación de Next.js App Router, Redux Toolkit, Zod y shadcn/ui
  (enlaces al final de `CONTRIBUTING.md`).
