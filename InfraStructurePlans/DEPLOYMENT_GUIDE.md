# DATABI Server — Guía de Arquitectura y Despliegue en Vercel

> Documentación técnica para el equipo. Cubre las decisiones arquitectónicas, la configuración de build, las lecciones aprendidas durante el despliegue a Vercel y las mejores prácticas de desarrollo.

---

## Tabla de Contenidos

1. [Architecture Overview](#1-architecture-overview)
2. [Configuration Reference](#2-configuration-reference)
3. [Development Guidelines & Best Practices](#3-development-guidelines--best-practices)
4. [Deployment Flow](#4-deployment-flow)
5. [Historial de Problemas Resueltos](#5-historial-de-problemas-resueltos)

---

## 1. Architecture Overview

### Enfoque Actual: Native TypeScript Serverless via Vercel

El backend utiliza **Vercel Serverless Functions** con TypeScript nativo. A diferencia de un bundle único, Vercel compila y ejecuta directamente el árbol de imports desde `api/index.ts` como punto de entrada.

```
api/index.ts  ←── Entry Point (Vercel Serverless Function)
    │
    ├── app.ts              (Express app + middleware)
    ├── routes/routes.ts    (Router principal)
    │   ├── authRoutes.ts
    │   ├── geoRoutes.ts
    │   ├── companyRoutes.ts
    │   ├── externalDbRoutes.ts
    │   └── tableDataRoutes.ts
    ├── controllers/        (Handlers HTTP)
    ├── services/           (Lógica de negocio)
    ├── models/             (Mongoose schemas)
    └── utils/              (Helpers compartidos)
```

### ¿Por qué este enfoque y no Single Bundle?

| Aspecto               | Bundle Único                  | Native Serverless (actual)          |
| --------------------- | ----------------------------- | ----------------------------------- |
| Build output          | `dist/bundle.js` (~MB)        | Vercel compila desde source         |
| Resolución de imports | No requiere extensiones `.js` | Requiere `.js` explícito (NodeNext) |
| Cold start            | Mayor (bundle grande)         | Menor (Vercel optimiza)             |
| Debug                 | Difícil (código minificado)   | Stack traces con rutas TS reales    |
| Dependencias nativas  | Problemático (bcrypt)         | Resuelto usando bcryptjs            |

### Vercel como Compilador TypeScript

Vercel detecta el directorio `api/` y **compila TypeScript automáticamente** incluyendo todo el árbol de imports. Por eso los stack traces en producción muestran rutas `.ts` (con source maps) en lugar de `.js`:

```
at MultiDbManager.getModel (/vercel/path0/utils/multiDbManager.ts:79:13)
```

El script `tsup` genera `dist/api/index.js` pero **Vercel usa su propia compilación** a partir de los fuentes. El tsup build sirve para validar localmente que el código compila sin errores.

---

## 2. Configuration Reference

### `tsup.config.ts`

```typescript
import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['api/index.ts'], // Único entry point — Vercel lo expande
  format: ['esm'], // ESM nativo, no CommonJS
  target: 'node20', // Node 20 en Vercel
  outDir: 'dist/api',
  outExtension: () => ({ js: '.js' }),

  clean: true,
  bundle: false, // Sin bundle: solo transpila api/index.ts
  splitting: false,
  sourcemap: false,
  shims: true,
  dts: false,
  minify: false,
});
```

> **Nota**: `bundle: false` significa que el build local solo transpila `api/index.ts`. El resto del código lo compila Vercel en producción. El script `scripts/rewrite-extensions.js` reescribe imports locales a `.js` en el output de `dist/`.

### `tsconfig.json`

```json
{
  "compilerOptions": {
    "module": "esnext",
    "target": "es2020",
    "moduleResolution": "NodeNext", // Exige extensiones .js explícitas en imports
    "allowJs": true,
    "checkJs": false,
    "lib": ["es2020"],
    "types": ["node"],
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "isolatedModules": true,
    "noEmit": true, // Solo type-check, no emite archivos
    "verbatimModuleSyntax": true
  },
  "include": ["api/**/*.ts", "*.ts"],
  "exclude": ["dist", "node_modules"]
}
```

**Puntos clave:**

- `moduleResolution: "NodeNext"` — **obliga** a usar extensiones `.js` explícitas en todos los imports relativos. Sin esto, Vercel no puede resolver los módulos en el entorno serverless Linux.
- `noEmit: true` — el tsconfig es solo para type-checking. El build real lo hace tsup.
- `verbatimModuleSyntax: true` — los imports de tipos deben usar `import type` explícito.

### `vercel.json`

```json
{
  "version": 2,
  "buildCommand": "npm run build",
  "installCommand": "npm install",
  "env": {
    "NODE_ENV": "production"
  },
  "routes": [
    {
      "src": "/(.*)",
      "methods": ["OPTIONS"],
      "headers": {
        "Access-Control-Allow-Origin": "https://databi-client-gamma.vercel.app",
        "Access-Control-Allow-Methods": "GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        "Access-Control-Allow-Credentials": "true"
      },
      "status": 200
    },
    {
      "src": "/(.*)",
      "dest": "/api/index.js"
    }
  ]
}
```

**Por qué `routes` en lugar de `rewrites`:**
Vercel **no enruta peticiones OPTIONS** a través de `rewrites`. Los preflight CORS enviados por el navegador devolvían 404 porque Vercel los descartaba antes de llegar a Express. La sección `routes` (API legacy pero más poderosa) permite interceptar OPTIONS por método y responder directamente con 200 + headers CORS sin pasar por Express.

### `api/index.ts` — Entry Point de Vercel

```typescript
import app from '../app.js';
import { startServer } from '../app.js';
import { syncAllDatabases } from '../externalDbHelpers/externalDbGenericMaster.js';
import { initGeoDb } from '../models/Geographic.js';

// 1. Inicializar conexión a GEO_CR (lazy — no bloquea si falla)
try {
  await initGeoDb();
  console.log('[API] Conexión GEO_CR lista');
} catch (error) {
  console.error('[initGeoDb] Error:', error);
}

// 2. Sincronizar bases de datos externas
try {
  await syncAllDatabases();
} catch (error) {
  console.error('[API] Error sincronizando bases de datos:', error);
}

// 3. Conectar MongoDB principal y preparar Express (DEBE hacerse con await)
try {
  await startServer();
  console.log('[API] MongoDB conectado y servidor listo');
} catch (error) {
  console.error('[API] Error iniciando servidor:', error);
  process.exit(1);
}

export default app;

export const config = {
  runtime: 'nodejs',
  maxDuration: 60,
};
```

**Orden crítico:**

1. `initGeoDb()` — conexión a la BD geográfica (lazy, no fatal si falla)
2. `syncAllDatabases()` — sincronizar BDs externas
3. `await startServer()` — **DEBE ser awaited**. Sin el await, los primeros requests llegan antes de que `mongoose.connect()` termine y se produce un timeout de 10 segundos en Mongoose.

---

## 3. Development Guidelines & Best Practices

### Imports Relativos — Extensiones `.js` Obligatorias

Con `moduleResolution: "NodeNext"`, **todos los imports locales deben tener extensión `.js`**, incluso cuando el archivo fuente es `.ts`.

```typescript
// ✅ Correcto
import { User } from '../models/userModel.js';
import { asyncHandler } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';

// ❌ Incorrecto — falla en Vercel Serverless Linux
import { User } from '../models/userModel';
import { asyncHandler } from '../utils/errorHandlerUtils';
```

**Regla**: Siempre importar con `.js`. TypeScript con NodeNext resuelve `.js` → `.ts` en tiempo de compilación.

### Manejo de Parámetros con `getParamAsString`

Express puede devolver `string | string[] | ParsedQs | undefined` para query params y body fields. El helper `getParamAsString` normaliza esto:

```typescript
import { getParamAsString } from '../utils/paramUtils.js';

// Express puede retornar un array si el parámetro se repite en la URL
// Ej: ?id=1&id=2 → req.query.id = ['1', '2']
const id = getParamAsString(req.query.id); // Siempre devuelve string

// Con extractParams para múltiples parámetros a la vez:
import { extractParams } from '../utils/paramUtils.js';
const { companyId, page, limit } = extractParams(req, ['companyId', 'page', 'limit']);
```

### Conexiones MongoDB Múltiples (`MultiDbManager`)

El proyecto usa múltiples bases de datos MongoDB. **No usar `mongoose.model()` directamente** para modelos de BDs secundarias:

```typescript
// ✅ Correcto — usa MultiDbManager
export function getProvinciaModel(): mongoose.Model<IProvincia> {
  ensureGeoConnection(); // lazy init: crea conexión si no existe
  return MultiDbManager.getInstance().getModel<IProvincia>(
    GEO_DB_NAME,
    'Provincia',
    ProvinciaSchema
  );
}

// ❌ Incorrecto — usa la conexión principal de Mongoose
const Provincia = mongoose.model('Provincia', ProvinciaSchema);
```

**Patron Lazy Init**: Las factory functions deben llamar `ensureGeoConnection()` o similar antes de acceder al modelo. Esto garantiza que la conexión existe incluso si el startup no completó correctamente.

### Dependencias Nativas — bcryptjs en lugar de bcrypt

**No usar `bcrypt`** (requiere compilación binaria C++ que falla en Vercel Linux):

```bash
# ❌ Falla en Vercel
npm install bcrypt

# ✅ Funciona en Vercel (puro JavaScript)
npm install bcryptjs
```

La API de `bcryptjs` es idéntica a `bcrypt`:

```typescript
import bcrypt from 'bcryptjs';

const hash = await bcrypt.hash(password, SALT_ROUNDS);
const valid = await bcrypt.compare(password, hash);
```

### Rate Limiting con `trust proxy`

En Vercel, todas las peticiones pasan por el proxy de Vercel que agrega el header `X-Forwarded-For`. Express necesita saber que debe confiar en ese header para identificar la IP real del cliente:

```typescript
const app = express();
app.set('trust proxy', 1); // Debe ir ANTES de cualquier middleware
```

Sin esto, `express-rate-limit` lanza `ERR_ERL_UNEXPECTED_X_FORWARDED_FOR` y devuelve 500 en rutas con rate limiting.

---

## 4. Deployment Flow

### Variables de Entorno en Vercel

Configurar en **Vercel Dashboard → Settings → Environment Variables**:

| Variable                  | Descripción                                     |
| ------------------------- | ----------------------------------------------- |
| `MONGO_URI`               | URI de MongoDB Atlas (BD principal DATABI)      |
| `GEO_MONGO_URI`           | URI de MongoDB Atlas (BD GEO_CR)                |
| `ENCRYPTION_KEY`          | Clave AES-256 para encriptación de credenciales |
| `ENCRYPTION_IV`           | IV para encriptación                            |
| `SESSION_COOKIE_NAME`     | Nombre de la cookie de sesión                   |
| `SESSION_COOKIE_SECURE`   | `true` en producción                            |
| `SESSION_COOKIE_SAMESITE` | `none` en producción (cross-origin)             |
| `P_LIMIT`                 | Concurrencia para operaciones en paralelo       |

> **Importante**: Después de agregar variables de entorno en Vercel, se requiere un nuevo deployment para que tomen efecto.

### Checklist Pre-Deploy

```bash
# 1. Verificar tipos TypeScript sin emitir archivos
npm run typecheck

# 2. Compilar (valida que tsup no tenga errores)
npm run build

# 3. Verificar build output
cat dist/api/index.js

# 4. Commit y push a development
git add .
git commit -m "feat: descripción del cambio"
git push origin development
```

### Flujo de Ramas

```
feature/xxx → development → master
                ↑               ↑
           Vercel preview   Vercel production
```

Vercel está configurado para deployar automáticamente desde `development`. Los merges a `master` van a producción.

---

## 5. Historial de Problemas Resueltos

Esta sección documenta todos los problemas encontrados durante el despliegue a Vercel y sus soluciones definitivas.

---

### P1 — `vercel.json` Schema Validation: propiedad `public` no permitida

**Síntoma**: Build falla con `"The 'vercel.json' schema validation failed... should NOT have additional property 'public'"`

**Causa**: La propiedad `"public": false` era válida en versiones antiguas de Vercel v1 pero fue removida en v2.

**Solución**: Eliminar `"public": false` del `vercel.json`.

---

### P2 — ESM Module Resolution: `Cannot find module '/var/task/controllers/companyController'`

**Síntoma**: En Vercel, los imports sin extensión fallan con `Cannot find module`.

**Causa**: En el entorno serverless Linux de Vercel con ESM nativo, Node.js no resuelve módulos sin extensión de archivo. A diferencia de CommonJS, ESM requiere rutas explícitas.

**Solución**: Actualizar todos los imports relativos en los 23+ archivos del proyecto para incluir extensión `.js` explícita:

```typescript
// Antes
import { User } from '../models/userModel';
// Después
import { User } from '../models/userModel.js';
```

---

### P3 — Dependencia nativa: `bcrypt` falla compilación en Vercel

**Síntoma**: Build falla con errores de compilación de módulos nativos C++.

**Causa**: `bcrypt` usa un addon nativo (`bcrypt_lib.node`) que debe compilarse para la arquitectura target. Vercel no puede compilar binarios nativos arbitrarios.

**Solución**: Migrar a `bcryptjs` (implementación pura JavaScript con API idéntica).

---

### P4 — CORS Error: preflight OPTIONS devuelve 404

**Síntoma**: `Response to preflight request doesn't pass access control check: No 'Access-Control-Allow-Origin' header is present`

**Causa raíz (crítica)**: Vercel **no enruta peticiones OPTIONS a través de `rewrites`**. Los preflight requests del navegador son interceptados por la infraestructura de Vercel y devuelven 404 antes de llegar a Express. Por eso ningún log de Express mostraba las peticiones OPTIONS.

**Lo que NO funcionó**:

- `app.options('*', cors(...))` → `path-to-regexp` rechaza `*` en versiones modernas
- `app.options('(.*)', cors(...))` → `path-to-regexp` rechaza paréntesis
- `app.use()` con chequeo de `req.method === 'OPTIONS'` → no llega a Express
- `headers` en `vercel.json` con `source: "/(.*)"` → agrega headers pero status sigue siendo 404 (preflight falla con cualquier status no-2xx)

**Solución definitiva**: Usar la sección `routes` (legacy) de `vercel.json` que sí permite interceptar por método HTTP y devolver una respuesta estática:

```json
{
  "routes": [
    {
      "src": "/(.*)",
      "methods": ["OPTIONS"],
      "headers": {
        "Access-Control-Allow-Origin": "https://databi-client-gamma.vercel.app",
        "Access-Control-Allow-Credentials": "true",
        ...
      },
      "status": 200
    },
    { "src": "/(.*)", "dest": "/api/index.js" }
  ]
}
```

**Por qué `Access-Control-Allow-Origin` no puede ser `*`**: Cuando el frontend envía `credentials: 'include'` (cookies/Authorization header), el navegador rechaza respuestas con `Origin: *`. Debe ser el origen exacto.

---

### P5 — MongoDB GEO_CR: `No existe conexión para BD "GEO_CR"`

**Síntoma**: `GET /geo/provincias` devuelve 500 con `[MultiDbManager] No existe conexión para BD "GEO_CR"`.

**Causa**: `initGeoDb()` fallaba silenciosamente si `GEO_MONGO_URI` no estaba definida en Vercel (retornaba sin throw, el catch lo swallowaba), dejando la conexión sin crear.

**Causa secundaria (robustez)**: El `disconnected` event handler en `MultiDbManager` eliminaba la conexión del Map cuando MongoDB cerraba la conexión por inactividad entre requests serverless. El siguiente request encontraba el Map vacío.

**Solución en dos partes**:

1. **Lazy initialization** en las factory functions de modelos geográficos:

```typescript
function ensureGeoConnection(): void {
  if (MultiDbManager.getInstance().hasConnection(GEO_DB_NAME)) return;
  const uri = process.env.GEO_MONGO_URI;
  if (!uri) throw new Error('[Geographic] GEO_MONGO_URI no está definida');
  MultiDbManager.getInstance().getConnection(uri, GEO_DB_NAME);
}

export function getProvinciaModel() {
  ensureGeoConnection(); // Crea conexión si no existe
  return MultiDbManager.getInstance().getModel(...);
}
```

2. **No eliminar del Map en disconnect**:

```typescript
// Antes (problemático)
conn.on('disconnected', () => {
  this.connections.delete(dbName); // ❌ Mongoose no puede reconectar
});

// Después (correcto)
conn.on('disconnected', () => {
  console.warn(
    `[MultiDbManager] Desconectado de BD: ${dbName} — Mongoose reconectará automáticamente`
  );
  // No se elimina: Mongoose maneja la reconexión
});
```

**Por qué funciona**: `mongoose.createConnection()` con `bufferCommands: true` (default) encola los queries hasta que la conexión esté lista. No es necesario esperar la conexión antes de crear modelos.

---

### P6 — MongoDB Principal: Timeout en primer request

**Síntoma**: `MongooseError: Operation 'users.findOne()' buffering timed out after 10000ms`

**Causa**: `startServer()` en `api/index.ts` se llamaba sin `await`. El módulo exportaba `app` inmediatamente, Vercel empezaba a aceptar requests, pero `mongoose.connect()` no había completado aún. El primer request que tocaba la BD encontraba el buffer lleno y timeout.

```typescript
// ❌ Antes — fire and forget
startServer().catch(console.error);
export default app; // app exportado antes de que MongoDB conecte

// ✅ Después — await garantiza que MongoDB esté listo
await startServer();
export default app;
```

---

### P7 — Rate Limiter: `ERR_ERL_UNEXPECTED_X_FORWARDED_FOR`

**Síntoma**: `POST /auth/register` devuelve 500. Log: `ValidationError: The 'X-Forwarded-For' header is set but the Express 'trust proxy' setting is false`

**Causa**: Vercel agrega automáticamente el header `X-Forwarded-For` con la IP real del cliente. `express-rate-limit` detecta este header pero Express no está configurado para confiar en él (configuración por defecto `trust proxy: false`), lo que genera un error de validación que resulta en 500.

**Solución**: Agregar `trust proxy` inmediatamente después de crear la app Express:

```typescript
const app = express();
app.set('trust proxy', 1); // Confiar en el primer proxy (Vercel)
```

---

### P8 — CORS: `Access-Control-Allow-Origin` wildcard con credentials

**Síntoma**: `The value of the 'Access-Control-Allow-Origin' header in the response must not be the wildcard '*' when the request's credentials mode is 'include'`

**Causa**: El frontend envía `credentials: 'include'` para incluir cookies en las peticiones. El estándar CORS prohíbe `Access-Control-Allow-Origin: *` cuando se usan credenciales.

**Solución**: Especificar el origen exacto en lugar del wildcard:

```json
"Access-Control-Allow-Origin": "https://databi-client-gamma.vercel.app"
```

Y en Express (para las peticiones reales, no preflight):

```typescript
const allowedOrigins = ['https://databi-client-gamma.vercel.app', 'http://localhost:3000'];
const corsOptions = {
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    callback(new Error('CORS no permitido'));
  },
  credentials: true,
};
```
