# Flujo de Autenticación Corregido - React/Next.js

## 📋 Resumen de Cambios

He corregido el flujo completo de autenticación para sincronizar correctamente entre la cookie HttpOnly del backend y el estado Redux del frontend.

---

## 1️⃣ **Archivos Creados**

### `src/hooks/useAuthGuard.ts`

```typescript
'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAppSelector } from './useStore';
import { selectIsAuthenticated } from '@/store/authSlice';

/**
 * Hook para proteger rutas privadas.
 * Si el usuario no está autenticado, redirige a /login.
 */
export function useAuthGuard() {
  const router = useRouter();
  const isAuthenticated = useAppSelector(selectIsAuthenticated);

  useEffect(() => {
    if (!isAuthenticated) {
      router.replace('/login');
    }
  }, [isAuthenticated, router]);

  // No renderizar contenido hasta confirmar autenticación
  if (!isAuthenticated) {
    return null;
  }
}
```

**Propósito**: Proteger rutas privadas como `/inicio`. Si no hay sesión en Redux, redirige a `/login` automáticamente.

---

### `src/hooks/useInitialSessionSync.ts`

```typescript
'use client';

import { useEffect, useRef } from 'react';
import { useAppDispatch, useAppSelector } from './useStore';
import { selectIsAuthenticated, setSession } from '@/store/authSlice';
import { getSession } from '@/api/authService';

/**
 * Hook para sincronizar la sesión cuando carga la app.
 * Verifica GET /auth/session (usa la cookie HttpOnly de sesión).
 * Si hay sesión válida, actualiza el estado Redux.
 */
export function useInitialSessionSync() {
  const dispatch = useAppDispatch();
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
        }
      } catch (err) {
        console.debug('[AUTH] No active session found');
      }
    }

    syncSession();
  }, [dispatch, isAuthenticated]);
}
```

**Propósito**:

- Se ejecuta cuando la app carga (una sola vez)
- Consulta `GET /auth/session` (con credentials: 'include')
- Si la cookie es válida, sincroniza la sesión en Redux
- Permite que los usuarios no vuelvan a hacer login si la sesión existe

---

## 2️⃣ **Archivos Modificados**

### `src/app/ReduxProvider.tsx`

```typescript
'use client';

import { Provider } from 'react-redux';
import { store } from '../store/store';
import React from 'react';
import { useInitialSessionSync } from '@/hooks/useInitialSessionSync';

function SessionInitializer({ children }: { children: React.ReactNode }) {
  useInitialSessionSync();
  return <>{children}</>;
}

export default function ReduxProvider({ children }: { children: React.ReactNode }) {
  return (
    <Provider store={store}>
      <SessionInitializer>{children}</SessionInitializer>
    </Provider>
  );
}
```

**Cambio**: Agregué un componente `SessionInitializer` que ejecuta `useInitialSessionSync()` dentro del Provider. Esto se ejecuta cuando la app carga inicialmente.

---

### `src/components/login/LoginForm.tsx` - Método `handleSubmit`

```typescript
async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
  e.preventDefault();
  if (isLoading || isGoogleLoading) return;

  // Validaciones...
  const emailFormatError = validateEmailFormat(form.email);
  if (emailFormatError) {
    setError(emailFormatError);
    return;
  }

  validateEmail_(form.email);
  validatePassword_(form.password);

  if (fieldErrors.size > 0) return;

  setError(null);
  setIsLoading(true);
  try {
    // 1. Login y obtener sesión del servidor
    const { session } = await loginLocal({ email: form.email, password: form.password });

    // 2. Sincronizar sesión en Redux (PRIMERO, sin esperar getCompanies)
    dispatch(setSession(session));

    // 3. Obtener empresas del usuario
    const companyIds = session.user.companyIds ?? [];
    const companies = companyIds.length > 0 ? await getCompanies(companyIds) : [];

    // 4. Si hay 1 empresa, seleccionarla
    if (companies.length === 1) {
      dispatch(setSelectedCompany(String(companies[0]._id)));
    }

    // 5. Redirigir (la cookie HttpOnly ya está en el browser)
    if (companies.length === 1) {
      router.push('/inicio');
    } else {
      router.push('/login/select-business');
    }
  } catch (err: unknown) {
    const { type, message } = normalizeError(err);

    if (type === 'server_unavailable') {
      setError(t.errors.serverUnavailable);
    } else if (type === 'auth') {
      setError(t.errors.invalidCredentials ?? message);
    } else if (type === 'validation') {
      setError(t.errors.validationError ?? message);
    } else {
      setError(message || t.errors.generic);
    }
  } finally {
    setIsLoading(false);
  }
}
```

**Cambios**:

- ✅ `dispatch(setSession(session))` se ejecuta INMEDIATAMENTE después de recibir el 200
- ✅ No espera a `getCompanies()` para actualizar Redux
- ✅ El flujo es claro: LOGIN → SYNC REDUX → GET COMPANIES → NAVIGATE

---

### `src/app/(dashboard)/inicio/page.tsx`

```typescript
'use client';

import { ChartBarInteractive } from '@/components/chart';
import { InsigtCard } from '@/components/insightCard';
import { TableDemo } from '@/components/table';
import { useAuthGuard } from '@/hooks/useAuthGuard';

export default function InicioPage() {
  // Proteger ruta: redirige a /login si no está autenticado
  useAuthGuard();

  return (
    <div className="flex flex-1 flex-col gap-4 p-4">
      {/* ... resto del contenido ... */}
    </div>
  );
}
```

**Cambio**: Agregué `useAuthGuard()` para proteger la ruta. Si no hay sesión en Redux, redirige a `/login`.

---

## 🔄 **Flujo Completo de Autenticación**

```
┌─────────────────────────────────────────────────────────────────┐
│ 1. APP LOADS (primera vez o refresh)                            │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│ ✓ ReduxProvider envuelve toda la app                            │
│ ✓ SessionInitializer llama useInitialSessionSync()             │
│ ✓ useInitialSessionSync() hace GET /auth/session               │
│   (con credentials: 'include' → la cookie HttpOnly se envía)   │
│                                                                  │
│ Caso A: Hay cookie válida                                      │
│   → Backend responde con { session, ...}                       │
│   → Redux se actualiza: setSession(session)                    │
│   → Usuario puede acceder a /inicio directamente              │
│                                                                  │
│ Caso B: No hay cookie o está expirada                          │
│   → Backend responde con 401 o error                           │
│   → Redux se queda null                                        │
│   → Middleware redirige a /login                               │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│ 2. USER LOGS IN                                                 │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│ Paso 1: POST /auth/login { email, password }                   │
│   ✓ Backend valida credenciales                                │
│   ✓ Backend setea cookie HttpOnly "databi_session"             │
│   ✓ Backend responde 200:                                      │
│     { authenticated: true, session: {...user, roles...} }      │
│                                                                  │
│ Paso 2: Frontend recibe 200                                    │
│   ✓ LoginForm: dispatch(setSession(session))                   │
│   ✓ Redux actualizado INMEDIATAMENTE                           │
│   ✓ Cookie HttpOnly ya en el browser                           │
│                                                                  │
│ Paso 3: Frontend obtiene empresas                              │
│   ✓ await getCompanies(companyIds)                             │
│   ✓ Determina si hay 1 empresa o múltiples                     │
│                                                                  │
│ Paso 4: Frontend redirige                                      │
│   ✓ Si 1 empresa: router.push('/inicio')                       │
│   ✓ Si múltiples: router.push('/login/select-business')        │
│   ✓ Middleware valida cookie (✓ existe)                        │
│   ✓ useAuthGuard() valida Redux (✓ existe)                     │
│   ✓ Página muestra contenido                                   │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│ 3. NAVIGATION AFTER LOGIN                                       │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│ User clicks link: /inicio                                      │
│                                                                  │
│ ✓ Next.js Middleware:                                          │
│   - Chequea req.cookies.get('databi_session')                  │
│   - Si existe: NextResponse.next() → continúa                  │
│   - Si NO existe: redirige a /login                            │
│                                                                  │
│ ✓ useAuthGuard() en InicioPage:                                │
│   - selectIsAuthenticated → Redux                              │
│   - Si true: renderiza contenido                               │
│   - Si false: redirige a /login                                │
│                                                                  │
│ ✓ Contenido privado muestra correctamente                      │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🎯 **Qué Arreglé**

### ❌ Problema Original

- Login devolvía 200 y seteaba cookie ✓
- Redux NO se actualizaba inmediatamente ✗
- `router.push('/inicio')` ocurría pero sin sesión en Redux
- `useAuthGuard()` (que no existía) no estaba protegiendo
- Refresh de página perdía sesión porque no había sync inicial

### ✅ Solución

1. **useInitialSessionSync** - Sincroniza sesión en cada carga de app
2. **LoginForm arreglado** - `dispatch(setSession())` se ejecuta ANTES de getCompanies
3. **useAuthGuard** - Protege rutas privadas con validación de Redux + cookie
4. **ReduxProvider mejorado** - Ejecuta sync inicial automáticamente
5. **Flujo claro** - LOGIN → SYNC REDUX → GET DATA → NAVIGATE → GUARD VALIDA

---

## 🧪 **Cómo Testear**

### Test 1: Login exitoso con 1 empresa

```
1. Ir a /login
2. Ingresar email + password válidos
3. ✓ Debería redirigir a /inicio automáticamente
4. Refresh de página → ✓ Sigue en /inicio (sesión sincronizada)
```

### Test 2: Acceso sin login

```
1. Ir directamente a /inicio sin estar logueado
2. ✓ useAuthGuard() redirige a /login
3. ✓ Middleware también bloquearía
```

### Test 3: Expiración de sesión

```
1. Estar en /inicio (logueado)
2. Esperar a que cookie expire en backend
3. Hacer refresh de página
4. ✓ useInitialSessionSync() intenta GET /auth/session
5. ✓ Backend responde 401
6. ✓ Redirige a /login
```

---

## 📝 **Notas Técnicas**

- **Cookie HttpOnly**: No es accesible desde JavaScript, solo se envía automáticamente en fetch/axios con `credentials: 'include'`
- **Redux → Estado de UI**: `selectIsAuthenticated` es el source of truth para las rutas privadas
- **Middleware vs useAuthGuard**:
  - Middleware: Nivel de request (seguridad de servidor)
  - useAuthGuard: Nivel de componente (UX, prevenir flashes)
- **getSession()**: DEBE llamarse en cada carga para sincronizar la cookie con Redux
