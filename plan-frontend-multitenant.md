# 🖥️ Plan Frontend: Multi-tenant por empresa — DATABI

> **¿Para quién es esto?** Para cualquier persona del equipo que trabaje en el
> frontend (Next.js). Lee primero el plan de backend (`plan-database.md`) para
> entender el contexto completo. Este plan asume que el backend **ya implementó**
> los cambios de su plan, o que se trabajan en paralelo en ramas separadas.
>
> **¿Qué resuelve este plan?** El backend va a separar los datos de QuickBooks por
> empresa. Pero hoy el frontend tiene el `companyId` **hardcodeado** como variable
> de entorno, lo que significa que todas las requests siempre pertenecen a la misma
> empresa sin importar quién esté logueado. Vamos a arreglar eso.

---

## 0. Contexto importante: "empresa" puede ser una sola persona

Hoy en el sistema **no existe una asociación forzosa entre usuario y empresa**.
Un usuario se registra creando una "empresa" (que puede ser su propia persona),
pero usuarios que existían antes del flujo actual pueden tener `companyIds: []`
vacío en su sesión.

Esto explica por qué `COMPANY_ID` nació como variable de entorno hardcodeada:
era el único workaround para que el sistema funcionara sin esa asociación.

### Implicaciones para este plan

| Caso                                           | `session.user.companyIds` | `selectedCompanyId` en Redux         |
| ---------------------------------------------- | ------------------------- | ------------------------------------ |
| Usuario nuevo (se registró con el nuevo flujo) | `[id-empresa]`            | Se fija en registro ✅               |
| Usuario que hizo login exitoso (1 empresa)     | `[id-empresa]`            | Se fija en `LoginForm` ✅            |
| Usuario que hizo login y eligió empresa        | `[id1, id2, ...]`         | Se fija en `BusinessSelectorForm` ✅ |
| **Usuario antiguo sin empresa asociada**       | `[]`                      | `null` ⚠️ **problema activo**        |
| **Cualquier usuario tras recargar la página**  | (viene de session)        | `null` ⚠️ **problema activo**        |

> ⚠️ **Dependencia con el backend:** el script de backfill de la Etapa 8 del plan
> de backend debe también poblar `User.companyIds` para usuarios existentes.
> Sin ese paso, los usuarios antiguos siempre tendrán `companyIds: []` y no
> podrán usar las funcionalidades multi-tenant. Este plan frontend asume que ese
> backfill ya se ejecutó, O que el usuario pasa por el flujo de selección de empresa.

---

## 1. El problema concreto (diagnóstico de los archivos actuales)

Estos son los puntos exactos del código frontend que hay que corregir:

### 1.1 `COMPANY_ID` hardcodeado en `src/config/api.ts`

```ts
// ❌ HOY — id fijo, fallback a un id hardcodeado en código
export const COMPANY_ID = process.env.NEXT_PUBLIC_COMPANY_ID || '691a633ffb8f9654ce33af92';
```

Este valor lo usan:

- `src/store/dataSourceSlice.ts` → para construir el endpoint de fuentes de datos
- `src/components/appModals/DataSourceModal.tsx` → para enviar `companyId` al crear

### 1.2 `fetchDataSources` ignora su propio argumento

```ts
// ❌ HOY — recibe companyId pero lo ignora por completo
export const fetchDataSources = createAsyncThunk(
  'dataSources/fetchDataSources',
  async (companyId: string, { rejectWithValue }) => {
    const endpoint = `${COMPANY_PATH}/${COMPANY_ID}${EXTERNAL_DBS_PATH}`; // usa la constante, no el arg
```

Y sus 3 callers pasan `'default'` (un string sin sentido):

```ts
// ❌ HOY — en fuentes-de-datos/page.tsx, visor-datos/page.tsx, parametros/page.tsx
dispatch(fetchDataSources('default'));
```

### 1.3 `DataSourceModal.tsx` usa la constante al crear

```ts
// ❌ HOY — hardcodeado
const createPayload = {
  // ...
  companyId: COMPANY_ID,
};
```

### 1.4 `useInitialSessionSync` no restaura `selectedCompanyId`

Al refrescar la página el navegador restaura la sesión desde el servidor
(`GET /auth/session`), pero **no** despacha `setSelectedCompany`. Como resultado,
`selectedCompanyId` queda en `null` en Redux aunque el usuario esté autenticado.

```ts
// ❌ HOY — en src/hooks/useInitialSessionSync.ts
if (response?.session) {
  dispatch(setSession(response.session)); // ← solo setSession, falta setSelectedCompany
}
```

Además, si el usuario **no tiene empresa asociada** (`companyIds: []`), el hook
no tiene a dónde redirigir — la sesión existe pero no hay tenant. Ese usuario
queda en el dashboard sin poder cargar datos.

---

## 2. El objetivo en una frase

> Que **todos** los requests de fuentes de datos y lectura de tablas usen el
> `companyId` **real** del usuario autenticado (desde el store de Redux), no uno
> hardcodeado en el código o en el entorno.

---

## 3. Mapa de archivos que vamos a tocar

| Archivo                                             | Qué cambia                                              |
| --------------------------------------------------- | ------------------------------------------------------- |
| `src/config/api.ts`                                 | Eliminar `COMPANY_ID`                                   |
| `src/hooks/useInitialSessionSync.ts`                | Despachar `setSelectedCompany` al restaurar sesión      |
| `src/components/login/BusinessSelectorForm.tsx`     | Seleccionar la empresa al crearla (usuario sin empresa) |
| `src/store/dataSourceSlice.ts`                      | Usar el argumento `companyId` real en el endpoint       |
| `src/components/appModals/DataSourceModal.tsx`      | Leer `companyId` del store Redux, no de la constante    |
| `src/app/(dashboard)/.../fuentes-de-datos/page.tsx` | Pasar `selectedCompanyId` real al dispatch              |
| `src/app/(dashboard)/.../visor-datos/page.tsx`      | Pasar `selectedCompanyId` real al dispatch              |
| `src/app/(dashboard)/.../parametros/page.tsx`       | Pasar `selectedCompanyId` real al dispatch              |

> **Lo que NO cambia:** `tableDataService.ts`, `virtualParamService.ts`,
> `reportServices.ts` y todo lo que use `externalDbId` para pedir datos de tablas.
> El backend ya sabe a qué tenant pertenece cada `externalDbId` — esa capa es
> transparente para el frontend.

---

## ETAPA F0 — Preparación (10 min)

1. Crea una rama nueva desde la misma base que la rama del backend (o desde `develop`):
   ```powershell
   git checkout -b users/<tu-nombre>/frontend-multitenant
   ```
2. Asegúrate de que la app compila:
   ```powershell
   npm run build   # o npx tsc --noEmit para solo verificar tipos
   ```
3. Inicia el servidor de dev y confirma que puedes loguearte y ver fuentes de datos:
   ```powershell
   npm run dev
   ```

> ✅ **Criterio de éxito:** la app arranca, el login funciona, y la página de
> fuentes de datos carga (aunque sea con los datos del hardcoded).

---

## ETAPA F1 — Restaurar `selectedCompanyId` al refrescar página

**Archivo:** `src/hooks/useInitialSessionSync.ts`

### El problema

Cuando el usuario recarga la página, `useInitialSessionSync` llama a
`GET /auth/session` y recibe la sesión del servidor. Despacha `setSession` (bien),
pero **no** despacha `setSelectedCompany`. El `selectedCompanyId` queda en `null`
hasta que el usuario se vuelva a loguear.

Hay dos sub-casos:

- **Usuario con empresa asociada** (`companyIds: [id]`): debe fijarse `selectedCompanyId`.
- **Usuario sin empresa asociada** (`companyIds: []`): debe redirigirse a
  `/login/select-business` para que cree o seleccione una. Esto es exactamente
  lo mismo que hace `LoginForm.tsx` cuando no encuentra empresas.

### La corrección

```ts
// src/hooks/useInitialSessionSync.ts
'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAppDispatch, useAppSelector } from './useStore';
import { selectIsAuthenticated, setSession, setSelectedCompany } from '@/store/authSlice';
import { getSession } from '@/api/authService';

export function useInitialSessionSync() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const isAuthenticated = useAppSelector(selectIsAuthenticated);
  const hasChecked = useRef(false);

  useEffect(() => {
    if (hasChecked.current || isAuthenticated) return;
    hasChecked.current = true;

    async function syncSession() {
      try {
        const response = await getSession();
        if (response?.session) {
          dispatch(setSession(response.session));

          const companyIds = response.session.user.companyIds ?? [];

          if (companyIds.length === 1) {
            // Caso normal: una sola empresa → seleccionarla directamente.
            dispatch(setSelectedCompany(companyIds[0]));
          } else if (companyIds.length > 1) {
            // Múltiples empresas → ir al selector (mismo comportamiento que LoginForm).
            // No fijamos nada; BusinessSelectorForm lo hará.
            router.push('/login/select-business');
          } else {
            // Sin empresa asociada (usuario antiguo o sin empresa aún).
            // Redirigir al selector donde puede crear una nueva.
            router.push('/login/select-business');
          }
        }
      } catch (err) {
        console.debug('[AUTH] No active session found');
      }
    }

    syncSession();
  }, [dispatch, isAuthenticated, router]);
}
```

> ℹ️ `useRouter` de Next.js solo funciona en Client Components. Asegúrate de que
> el componente donde se llama este hook tenga `'use client'` (o que el hook lo
> declare internamente, como se muestra arriba).

> ⚠️ Si el usuario tiene múltiples empresas y recarga estando ya en el dashboard,
> este código lo manda al selector de empresa de nuevo. Si en el futuro quieres
> persistir la elección, guarda el `selectedCompanyId` en `localStorage` antes de
> redirigir y léelo de vuelta en `BusinessSelectorForm`.

> ✅ **Criterio de éxito:** después de recargar la página:
>
> - Si el usuario tiene una empresa: `selectedCompanyId` en Redux tiene el id correcto.
> - Si no tiene empresa: se redirige a `/login/select-business` y puede crear una.

---

## ETAPA F1b — Seleccionar la empresa al crearla en el selector

**Archivo:** `src/components/login/BusinessSelectorForm.tsx`

### El problema

Este es el caso más importante del contexto "empresa = persona": un usuario
**sin empresa asociada** (`companyIds: []`) es redirigido aquí por la Etapa F1.
Crea su primera empresa con `handleCreateCompany`, pero hoy ese handler **solo la
agrega a la lista local** y no despacha `setSelectedCompany` ni redirige. El
usuario se queda atascado en el selector con `selectedCompanyId` en `null`.

```ts
// ❌ HOY — en BusinessSelectorForm.tsx
const handleCreateCompany = useCallback(async () => {
  if (!newCompanyName.trim()) return;
  setCreating(true);
  setError(null);
  try {
    const created = await addCompany(newCompanyName.trim());
    setNewCompanyName('');
    setCompanies((prev) => [...prev, created]); // ← solo agrega a la lista, no selecciona
  } catch (err: unknown) {
    setError(err instanceof Error ? err.message : 'Error al crear negocio');
  } finally {
    setCreating(false);
  }
}, [newCompanyName]);
```

### La corrección

Si el usuario **no tenía ninguna empresa** (acaba de crear la primera), selecciónala
y llévalo al dashboard automáticamente. Si ya tenía otras, solo agrégala a la lista
para que elija (comportamiento actual).

```ts
// src/components/login/BusinessSelectorForm.tsx
const handleCreateCompany = useCallback(async () => {
  if (!newCompanyName.trim()) return;
  setCreating(true);
  setError(null);
  try {
    const created = await addCompany(newCompanyName.trim());
    setNewCompanyName('');

    // NUEVO: si era su primera/única empresa, seleccionarla y entrar al dashboard.
    if (companies.length === 0) {
      dispatch(setSelectedCompany(String(created._id)));
      router.push('/inicio');
      return;
    }

    setCompanies((prev) => [...prev, created]);
  } catch (err: unknown) {
    setError(err instanceof Error ? err.message : 'Error al crear negocio');
  } finally {
    setCreating(false);
  }
}, [newCompanyName, companies.length, dispatch, router]);
```

> ⚠️ **Dependencia con el backend:** para que esto funcione end-to-end, el endpoint
> `POST /companies` (que usa `addCompany`) debe **asociar la empresa recién creada
> al usuario logueado** (agregar su `_id` a `User.companyIds`) y devolver la empresa
> con su `_id`. Si el backend no hace esa asociación, al recargar la sesión el
> usuario volverá a tener `companyIds: []`. Coordina esto con el equipo de backend.

> ✅ **Criterio de éxito:** un usuario sin empresa entra, crea una, y aterriza en
> el dashboard con `selectedCompanyId` correcto. Al recargar, sigue teniendo su
> empresa (porque el backend la asoció a su usuario).

---

## ETAPA F2 — Corregir `fetchDataSources` para usar `companyId` real

**Archivo:** `src/store/dataSourceSlice.ts`

### El problema

El thunk recibe `companyId` como argumento pero lo ignora, usando la constante
`COMPANY_ID` que viene del env. Hay que hacer que use el argumento.

### La corrección

```ts
// src/store/dataSourceSlice.ts

// 1. Eliminar la importación de COMPANY_ID
import { COMPANY_PATH, EXTERNAL_DBS_PATH } from '@/config/api';
// (borrar COMPANY_ID de esta línea)

// 2. Usar el argumento companyId en el endpoint
export const fetchDataSources = createAsyncThunk(
  'dataSources/fetchDataSources',
  async (companyId: string, { rejectWithValue }) => {
    try {
      const endpoint = `${COMPANY_PATH}/${companyId}${EXTERNAL_DBS_PATH}`; // ← usar arg
      const data = await apiFetch<IExternalDbClient[]>(endpoint);
      return [...data, ...mockDataSources] as IExternalDbClient[];
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : getLocaleTexts().common.errors.loadDataSources;
      return rejectWithValue(message);
    }
  }
);
```

> ✅ **Criterio de éxito:** el thunk compila sin errores de TypeScript. No tiene
> efecto visible aún porque los callers todavía pasan `'default'`.

---

## ETAPA F3 — Corregir los callers de `fetchDataSources`

Hay **tres páginas** que llaman `dispatch(fetchDataSources('default'))`. Cada una
debe obtener el `companyId` del store y pasarlo.

### Patrón común (aplica en las 3 páginas)

```ts
// Importar el selector
import { selectSelectedCompanyId } from '@/store/authSlice';

// Dentro del componente
const selectedCompanyId = useAppSelector(selectSelectedCompanyId);

// En el useEffect
React.useEffect(() => {
  // Si selectedCompanyId es null, el usuario no tiene empresa asociada aún.
  // No lanzamos el fetch — la F1 ya redirige a /login/select-business en ese caso.
  if (!selectedCompanyId) return;
  dispatch(fetchDataSources(selectedCompanyId));
}, [dispatch, selectedCompanyId]);
```

> ℹ️ El `if (!selectedCompanyId) return` es solo una red de seguridad. Si la
> Etapa F1 funciona correctamente, un usuario sin empresa nunca llegará a estas
> páginas del dashboard.

### Archivo 1: `src/app/(dashboard)/centro-de-ajustes/fuentes-de-datos/page.tsx`

```diff
+ import { selectSelectedCompanyId } from '@/store/authSlice';

  export default function DataSourcesPage() {
    const dataSources = useAppSelector(selectNormalizedDataSources);
+   const selectedCompanyId = useAppSelector(selectSelectedCompanyId);
    const dispatch = useAppDispatch();
    // ...

    React.useEffect(() => {
-     dispatch(fetchDataSources('default'));
+     if (!selectedCompanyId) return;
+     dispatch(fetchDataSources(selectedCompanyId));
-   }, [dispatch]);
+   }, [dispatch, selectedCompanyId]);
```

### Archivo 2: `src/app/(dashboard)/visor-datos/page.tsx`

Mismo patrón que Archivo 1.

### Archivo 3: `src/app/(dashboard)/centro-de-ajustes/parametros/page.tsx`

Mismo patrón que Archivo 1.

> ✅ **Criterio de éxito:** al abrir las tres páginas, la Network tab del navegador
> muestra requests a `/companies/<id-real>/external-dbs` (no el fallback hardcodeado)
> y las fuentes de datos del usuario logueado aparecen correctamente.

---

## ETAPA F4 — Corregir `DataSourceModal` para usar `companyId` dinámico

**Archivo:** `src/components/appModals/DataSourceModal.tsx`

### El problema

Al crear una fuente de datos, el modal envía `companyId: COMPANY_ID` (la constante
hardcodeada). Debe enviar el id de la empresa del usuario logueado.

### La corrección

```ts
// src/components/appModals/DataSourceModal.tsx

// 1. Eliminar la importación de COMPANY_ID
// import { COMPANY_ID } from '@/config/api';   ← BORRAR esta línea

// 2. Importar el selector
import { selectSelectedCompanyId } from '@/store/authSlice';

// 3. Dentro del componente, obtener el companyId del store
const selectedCompanyId = useAppSelector(selectSelectedCompanyId);

// 4. En handleSave, usar selectedCompanyId en lugar de COMPANY_ID
const createPayload = {
  name: dataSourceName,
  typeOfOrigin: typeOfOriginKey,
  endpointUrl: connectionUrl,
  syncMode: syncType,
  automaticSyncMode: syncType === SyncModeEnum.automatic ? syncFrequency : undefined,
  tables: tablesToSave,
  companyId: selectedCompanyId ?? '', // ← dinámico
};
```

> ⚠️ Si `selectedCompanyId` es `null`, el usuario no debería haber llegado al
> modal — la Etapa F1 lo redirige a `/login/select-business` antes de que pueda
> estar en el dashboard. Si aún así llega, enviar `companyId: ''` hará que el
> backend devuelva un error 400 que el modal ya muestra al usuario.

> ✅ **Criterio de éxito:** al crear una fuente de datos y revisar en MongoDB,
> el `ExternalDb` recién creado tiene el `companyId` correcto (el de la empresa
> logueada, no el hardcodeado).

---

## ETAPA F5 — Eliminar `COMPANY_ID` de `src/config/api.ts`

**Archivo:** `src/config/api.ts`

Una vez que los pasos F2, F3 y F4 estén completos y ya nadie importe `COMPANY_ID`,
elimina la constante:

```diff
  export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
- export const COMPANY_ID = process.env.NEXT_PUBLIC_COMPANY_ID || '691a633ffb8f9654ce33af92';
  export const COMPANY_PATH = process.env.NEXT_PUBLIC_COMPANY_PATH || '/companies';
```

También elimina `NEXT_PUBLIC_COMPANY_ID` de tu `.env.local` y de cualquier
configuración de CI/CD o Vercel. No tiene más uso.

> ✅ **Criterio de éxito:** `npx tsc --noEmit` no reporta errores. Ningún archivo
> importa `COMPANY_ID`.

---

## ETAPA F6 — Manejo de errores del backend multi-tenant

Con el nuevo backend, hay dos nuevos errores posibles que el frontend puede recibir:

| Situación                                    | HTTP | Mensaje backend                                    |
| -------------------------------------------- | ---- | -------------------------------------------------- |
| Empresa sin `dataDbName` (backfill no hecho) | 500  | `"La empresa no tiene BD de datos configurada"`    |
| `ExternalDb` sin `companyId`                 | 500  | `"ExternalDb sin companyId/dataDbName — se omite"` |

Estos errores solo deberían ocurrir **durante el período de transición** (antes de
que el script de backfill del backend haya corrido en producción). Sin embargo, es
buena práctica mostrarlos de forma inteligible al usuario.

### Qué revisar

1. **`useTableViewer.ts`** y páginas de visor de datos: si `fetchTableData` falla
   con un 500, ya debería caer en el `catch` existente. Verifica que el mensaje de
   error se muestre al usuario (no solo se loguee en consola).

2. **`useSaveDataSource.ts`** / **`useUpdateDataSource.ts`**: si `createExternalDbFull`
   falla (por ejemplo, la empresa no tiene `dataDbName`), el error debe mostrarse
   en el modal, no silenciarse.

3. No es necesario agregar lógica especial para estos errores. Solo asegúrate de
   que **los errores HTTP 500 existentes se propagan y muestran** — si ya están
   manejados genéricamente, no hay que cambiar nada.

> ✅ **Criterio de éxito:** si el backend devuelve un 500 con un mensaje claro,
> el frontend lo muestra al usuario en lugar de fallar silenciosamente.

---

## ETAPA F7 — Pruebas frontend (checklist)

Haz estas pruebas con **dos usuarios de empresas distintas** (A y B) en la BD
de prueba. El backend debe tener sus cambios desplegados o corriendo localmente.

**Login y sesión:**

- [ ] Loguear como empresa A → `selectedCompanyId` en Redux = id de empresa A.
- [ ] Recargar la página → `selectedCompanyId` **sigue siendo** el id de empresa A
      (no se pierde al refrescar).
- [ ] Loguear como empresa B → `selectedCompanyId` = id de empresa B.
- [ ] Loguear con un usuario sin empresa asociada → se redirige a
      `/login/select-business`, puede crear o seleccionar empresa, y después
      llega al dashboard con `selectedCompanyId` correcto.
- [ ] Usuario sin empresa crea su **primera** empresa en el selector → aterriza
      directamente en el dashboard (`/inicio`) con `selectedCompanyId` fijado, sin
      quedarse atascado en el selector.

**Fuentes de datos:**

- [ ] Como empresa A, abrir "Fuentes de datos" → se cargan **solo** las fuentes
      de empresa A.
- [ ] Como empresa B → se cargan **solo** las de empresa B.
- [ ] Revisar la Network tab: el endpoint dice `/companies/<id-empresa>/external-dbs`
      con el id correcto.

**Crear fuente de datos:**

- [ ] Como empresa A, crear una fuente nueva → en MongoDB, el `ExternalDb` recién
      creado tiene `companyId = id-empresa-A`.
- [ ] Los datos de QuickBooks sincronizados aparecen en `tenant_<id-empresa-A>`,
      no en la BD central.

**Visor de datos y parámetros:**

- [ ] Como empresa A, ver datos de una tabla → se muestran datos de empresa A.
- [ ] Como empresa B, ver la misma tabla (con el mismo nombre de fuente) → datos
      de empresa B. **Nunca** se cruzan.

**Errores:**

- [ ] Si el backend devuelve un 500 (empresa sin `dataDbName`), el frontend
      muestra un mensaje de error legible, no una pantalla en blanco.

---

## ETAPA F8 — Despliegue

El orden importa para no romper nada en producción:

1. Asegúrate de que el **backfill del backend** (Etapa 8 del plan de backend)
   ya corrió en producción antes de desplegar este código frontend. El backfill
   debe cubrir **dos cosas**:
   - Añadir `dataDbName` a todas las empresas existentes.
   - Añadir `companyIds` a todos los usuarios existentes (relacionarlos con su empresa).
   - Motivo: si el frontend empieza a enviar requests con el `companyId` dinámico
     pero las empresas o usuarios todavía no están vinculados, recibirás errores 500
     o el usuario será redirigido al selector de empresa en un loop.

2. Elimina `NEXT_PUBLIC_COMPANY_ID` de las variables de entorno de Vercel **después**
   de desplegar, no antes.

3. Merge a `develop` → prueba el checklist F7 completo → merge a `main`.

---

## Resumen rápido de cambios (para el PR)

| Etapa | Archivo                          | Qué cambia                                              | Riesgo   |
| ----- | -------------------------------- | ------------------------------------------------------- | -------- |
| F1    | `useInitialSessionSync.ts`       | Restaurar `selectedCompanyId`; redirigir si sin empresa | Bajo     |
| F1b   | `BusinessSelectorForm.tsx`       | Seleccionar la empresa al crearla (usuario sin empresa) | Bajo     |
| F2    | `dataSourceSlice.ts`             | Usar arg `companyId` en endpoint                        | Bajo     |
| F3    | 3 páginas con `fetchDataSources` | Pasar `selectedCompanyId` del store                     | Bajo     |
| F4    | `DataSourceModal.tsx`            | `companyId` desde store, no constante                   | Bajo     |
| F5    | `config/api.ts`                  | Eliminar `COMPANY_ID`                                   | Bajo     |
| F6    | Hooks de tabla/guardado          | Verificar manejo de errores 500                         | Muy bajo |

> **Regla final:** ninguno de estos cambios modifica la forma de los datos ni el
> contrato de la API. Son solo correcciones de "¿de dónde viene el `companyId`?".
> Si el backend aún no tiene sus cambios desplegados, este frontend **sigue
> funcionando igual que antes** (los datos van al mismo lugar, solo que ahora
> con el id correcto por usuario).

---

## Orden de ejecución (para otro modelo o para ti)

Las etapas están numeradas para leerse de corrido, pero tienen dependencias. Este
es el orden seguro para implementarlas una por una:

1. **F0** — Preparación (rama, build base).
2. **F1** — Restaurar `selectedCompanyId` al refrescar. Base de todo lo demás.
3. **F1b** — Seleccionar empresa al crearla. Depende del flujo de F1.
4. **F2** — Corregir `fetchDataSources`. Habilita que los callers pasen el id real.
5. **F3** — Corregir los 3 callers. Depende de F2 (la firma del thunk ya usa el arg).
6. **F4** — `DataSourceModal` usa el id del store. Independiente de F2/F3, pero se
   hace aquí porque también quita un uso de `COMPANY_ID`.
7. **F5** — Eliminar `COMPANY_ID`. **Solo** cuando F2 y F4 ya no lo importan, si no
   el build falla.
8. **F6** — Verificar manejo de errores 500. Independiente; se puede hacer en paralelo.
9. **F7** — Pruebas end-to-end.
10. **F8** — Despliegue (requiere que el backfill del backend ya haya corrido).

> **Regla de dependencias:** F5 es la única con orden estricto (va después de F2 y
> F4). El resto puede ajustarse, pero este orden minimiza errores de compilación
> intermedios.
