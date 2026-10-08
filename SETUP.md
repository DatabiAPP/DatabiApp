# 🚀 SETUP — Databi App

Guía para **instalar, configurar y ejecutar** el proyecto en tu máquina.

> ¿Quieres entender la arquitectura y tener un plan de estudio? Ve a
> [`ONBOARDING.md`](./ONBOARDING.md).

---

## 1. Requisitos

| Herramienta | Versión recomendada                                |
| ----------- | -------------------------------------------------- |
| Node.js     | 20.x o superior (el repo usa `@types/node@^20`)    |
| npm         | El que viene con Node 20                           |
| Backend     | Servidor Express de Databi corriendo (ver §3)      |
| Acceso npm  | Permiso para instalar `@ikxvxn/databi-sharedtypes` |

> El cliente **no habla con MongoDB directamente**: necesita un backend Express
> corriendo para que las llamadas a la API funcionen.

---

## 2. Instalación

```bash
# Clonar el repositorio (si aún no lo tienes)
git clone https://github.com/IKxvxn/DATABI-Client.git
cd DATABI-Client

# Instalar dependencias
npm install
```

El script `predev` reinstala automáticamente `@ikxvxn/databi-sharedtypes@latest`
(el contrato de tipos con el backend) cada vez que arrancas el servidor de
desarrollo, así que se mantiene siempre actualizado.

---

## 3. Variables de entorno (`.env.local`)

Crea un archivo **`.env.local`** en la raíz del proyecto. Todas las variables
tienen un valor por defecto en [`src/config/api.ts`](./src/config/api.ts) y
[`src/middleware.ts`](./src/middleware.ts), por lo que el proyecto **arranca
aunque no exista el archivo**, pero las llamadas a la API fallarán sin un backend
válido configurado.

```bash
# Base del backend Express (¡debe estar corriendo!)
NEXT_PUBLIC_API_URL=http://localhost:3001

# Empresa por defecto usada al cargar fuentes de datos
NEXT_PUBLIC_COMPANY_ID=<id-de-empresa>

# Idioma de la UI (i18n)
NEXT_PUBLIC_DEFAULT_LANG=es

# Nombre de la cookie de sesión que valida el middleware
SESSION_COOKIE_NAME=databi_session
```

La generación de archivos CSV, XLSX y PDF requiere además configurar
`BLOB_READ_WRITE_TOKEN` en el `.env` del proyecto `DATABI-Server`. Ese secreto
se obtiene desde Vercel Blob y no debe configurarse en el cliente.

| Variable                   | Uso                                        | Default                 |
| -------------------------- | ------------------------------------------ | ----------------------- |
| `NEXT_PUBLIC_API_URL`      | Base del backend Express                   | `http://localhost:3001` |
| `NEXT_PUBLIC_COMPANY_ID`   | Empresa por defecto para fetch de fuentes  | (id de ejemplo)         |
| `NEXT_PUBLIC_DEFAULT_LANG` | Idioma de i18n                             | `es`                    |
| `SESSION_COOKIE_NAME`      | Nombre de la cookie de sesión (middleware) | `databi_session`        |
| `NEXT_PUBLIC_*_PATH`       | Override de rutas de API                   | ver `config/api.ts`     |

---

## 4. Ejecutar el proyecto

```bash
# Servidor de desarrollo (Turbopack). Antes corre "predev".
npm run dev
```

Abre <http://localhost:3000>. La raíz `/` redirige a `/inicio`.

### Scripts disponibles (`package.json`)

| Script          | Qué hace                                                           |
| --------------- | ------------------------------------------------------------------ |
| `npm run dev`   | Servidor de desarrollo (Turbopack). Antes corre `predev`.          |
| `predev`        | `npm install @ikxvxn/databi-sharedtypes@latest` (contrato con API) |
| `npm run build` | Build de producción (Turbopack)                                    |
| `npm start`     | Sirve el build de producción (requiere `npm run build` antes)      |
| `npm run lint`  | ESLint                                                             |

### Producción

```bash
npm run build
npm start
```

---

## 5. Comprobación rápida de que todo funciona

1. `npm run dev` arranca sin errores.
2. `/login` carga (ruta pública).
3. Con el backend arriba, el login crea la cookie `databi_session` y te deja
   entrar a `/inicio`.
4. `/visor-datos` lista fuentes de datos y permite paginar una tabla.

---

## 6. Siguientes pasos

- Entender la arquitectura y seguir el plan de estudio → [`ONBOARDING.md`](./ONBOARDING.md).
- Convenciones de código y checklist de PR → [`CONTRIBUTING.md`](./CONTRIBUTING.md).
