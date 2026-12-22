# DatabiApp

Databi es una aplicación web para conectar fuentes de datos, consultar sus registros, generar reportes y administrar empresas, usuarios y permisos. El monorepo reúne el cliente, la API y el código que ambos comparten. **Se instalan y desarrollan juntos, pero el cliente y la API siguen siendo aplicaciones separadas**, con sus propios procesos, variables de entorno y despliegues.

## Mapa del proyecto

| Workspace | Qué contiene | Nombre para filtros |
| --- | --- | --- |
| [Cliente](apps/databi-client) | Next.js, React y Redux Toolkit. Incluye el inicio de sesión, el visor de datos, reportes, ajustes y registros de actividad. | `databi-app` |
| [API](apps/databi-server) | Express y MongoDB/Mongoose. Implementa autenticación, permisos por empresa, conexiones y sincronización de fuentes, consultas, reportes y auditoría. | `servidor` |
| [Contratos compartidos](packages/sharedtypes) | Tipos de solicitudes y respuestas, enumeraciones, constantes y funciones reutilizables de autorización, monedas, reportes, validación y fuentes de datos. No es un servidor. | `@dyland.blue/databi-sharedtypes` |

### Qué está junto y qué está separado

- **Junto:** un repositorio Git, una instalación desde la raíz y un único [lockfile](pnpm-lock.yaml). [pnpm](pnpm-workspace.yaml) enlaza los workspaces y [Turborepo](turbo.json) coordina el orden de las tareas. La [configuración de pnpm](.npmrc) también limita la longitud de las rutas de dependencias para Windows.
- **Separado:** cada workspace tiene su propio `package.json`, código, dependencias declaradas y pruebas. La API y el cliente tienen puertos, `.env`, artefactos de producción y pipelines independientes. Un cambio puede tocar los tres en un mismo commit, sin obligar a desplegar los dos si solo cambia uno.
- **Compartido entre apps:** ambas importan `@ikxvxn/databi-sharedtypes`, un alias local de `@dyland.blue/databi-sharedtypes`. Los cambios se hacen en [el código fuente del paquete](packages/sharedtypes/src), no en el `dist` generado. No hay que publicar una versión ni reinstalar al editar un contrato.

### Cómo se comunican

```text
Navegador → Cliente Next.js (:3000) → /backend/* → API Express (:3001) → MongoDB
                      ↘ contratos compartidos ↙
```

El navegador normalmente llama al cliente en su mismo origen. Next.js reenvía `/backend/*` a `NEXT_PUBLIC_API_URL`, lo que permite usar la cookie de sesión sin que el navegador tenga que hablar directamente con otro origen. La API valida la sesión y los permisos y accede a MongoDB. SharedTypes aporta el contrato que usan ambos lados; no tiene base de datos, puerto ni despliegue propio.

## Cómo correrlo en VS Code

### 1. Preparar la terminal

Abre la carpeta raíz **DatabiApp** y selecciona **Terminal → Nueva terminal**. Los comandos siguientes son para PowerShell. Usa **Node.js 24 LTS** y **pnpm 9.15.0**:

```powershell
node --version
corepack enable pnpm
pnpm --version
```

Si `corepack enable pnpm` falla con `EPERM` en `C:\Program Files\nodejs`, configura los accesos en tu carpeta de usuario sin abrir VS Code como administrador:

```powershell
$pnpmDir = Join-Path $env:LOCALAPPDATA 'corepack-shims'
New-Item -ItemType Directory -Force -Path $pnpmDir | Out-Null
corepack enable --install-directory $pnpmDir pnpm
$env:Path = "$pnpmDir;$env:Path"
pnpm.cmd --version
```

En una terminal nueva, repite las líneas que definen `$pnpmDir` y actualizan `$env:Path`. Si PowerShell bloquea `pnpm.ps1`, usa `pnpm.cmd` en los comandos de esta guía.

### 2. Configurar cada aplicación

Crea cada `.env` junto a su ejemplo **solo si aún no existe**. También puedes reutilizar los `.env` de desarrollo de los repositorios anteriores, cada uno en su app correspondiente.

```powershell
if (-not (Test-Path 'apps\databi-server\.env')) {
    Copy-Item 'apps\databi-server\.env.example' 'apps\databi-server\.env'
}
if (-not (Test-Path 'apps\databi-client\.env')) {
    Copy-Item 'apps\databi-client\.env.example' 'apps\databi-client\.env'
}
```

- **API:** en su [ejemplo de entorno](apps/databi-server/.env.example) están las variables disponibles. Para arrancar, sustituye los marcadores de `MONGO_URI`, `ENCRYPTION_KEY` (64 caracteres hexadecimales), `ENCRYPTION_IV` (32 caracteres hexadecimales) y `SESSION_SECRET` (mínimo 32 caracteres). Usa una instancia de MongoDB de desarrollo a la que tengas acceso. Configura también `TENANT_CLUSTER_URI` o `GEO_MONGO_URI` si vas a probar funciones que las necesiten.
- **Cliente:** en su [ejemplo de entorno](apps/databi-client/.env.example), `NEXT_PUBLIC_API_URL=http://localhost:3001` apunta a la API local. No copies credenciales de MongoDB ni claves del servidor al cliente. Las variables `NEXT_PUBLIC_*` no son secretas.

### 3. Instalar y arrancar

Desde la raíz:

```powershell
pnpm install --frozen-lockfile
pnpm dev
```

Abre **http://localhost:3000** cuando `databi-app#dev` muestre `Ready`. La API escucha en **http://localhost:3001** por defecto. Deja la terminal abierta y presiona **Ctrl+C** para detener el conjunto. Después de la primera instalación, normalmente solo necesitas `pnpm dev`.

| Tarea que muestra Turbo | Qué hace |
| --- | --- |
| `@dyland.blue/databi-sharedtypes#build` | Genera los contratos antes de que arranquen las apps. Puede mostrar un acierto de caché si no hubo cambios. |
| `@dyland.blue/databi-sharedtypes#dev` | Vigila el código compartido y lo recompila cuando cambia. |
| `databi-app#dev` | Levanta el cliente con recarga para desarrollo. |
| `servidor#dev` | Levanta la API y la reinicia cuando cambian sus fuentes o los contratos compilados. |

Para arrancar solo una app y sus contratos, sin levantar la otra:

```powershell
pnpm exec turbo run dev --filter=databi-app...
pnpm exec turbo run dev --filter=servidor...
```

Ejecuta solo el comando que necesites. Si arrancas únicamente el cliente, las pantallas que consultan datos necesitan una API disponible en `NEXT_PUBLIC_API_URL`.

### Si algo no abre

- **Puerto ocupado:** detén los procesos anteriores de Databi. Para cambiar el puerto del cliente, ejecuta `$env:PORT = '3010'` antes de `pnpm dev`. Para cambiar el de la API, edita `PORT` en su `.env` y haz que `NEXT_PUBLIC_API_URL` apunte al nuevo puerto.
- **El cliente abre, pero falla una consulta:** revisa el log de `servidor#dev` y prueba `Invoke-RestMethod http://localhost:3001/` en otra terminal. Si la API no responde, comprueba primero su `.env` y la conexión a MongoDB. Si responde, revisa `NEXT_PUBLIC_API_URL` y reinicia el cliente después de cambiarlo.

## Dónde hacer cambios

| Cambio | Carpeta |
| --- | --- |
| Páginas, componentes, textos o estado del cliente | [`src/app`](apps/databi-client/src/app), [`src/components`](apps/databi-client/src/components), [`src/i18n`](apps/databi-client/src/i18n) o [`src/store`](apps/databi-client/src/store) del cliente. Sus llamadas a la API están en [`src/api`](apps/databi-client/src/api). |
| Un endpoint nuevo o un cambio en la lógica de negocio | [`routes`](apps/databi-server/routes), [`controllers`](apps/databi-server/controllers) o [`services`](apps/databi-server/services) de la API. La persistencia está en [`models`](apps/databi-server/models) y la lógica de reportes en [`reports`](apps/databi-server/reports). |
| Un tipo, enumeración o función que necesitan ambas apps | [`src`](packages/sharedtypes/src) de SharedTypes. Para exponer una adición pública, revisa [`index.ts`](packages/sharedtypes/src/index.ts) y valida ambos consumidores. |

Para información de producto y convenciones de cada área, consulta el [README de la API](apps/databi-server/README.md), el [README del cliente](apps/databi-client/README.md) y la [guía de SharedTypes](packages/sharedtypes/CONTRIBUTING.md).

## Validación

Ejecuta estos comandos desde la raíz. Turbo ejecuta cada tarea donde está definida y compila primero las dependencias de workspace cuando corresponde.

```sh
pnpm build      # Genera dist/ en la API y SharedTypes, y .next/ en el cliente
pnpm typecheck  # Comprueba tipos sin emitir artefactos
pnpm lint       # Ejecuta los linters de ambas aplicaciones
pnpm test       # Ejecuta las suites configuradas en los tres workspaces
```

Las pruebas de integración de la API usan una instancia temporal de MongoDB; la primera ejecución puede descargar su binario. `pnpm clean` borra los artefactos de compilación de los workspaces, no las dependencias instaladas. Detén el modo dev antes de correrlo.

Para comprobar la interfaz en el navegador o explorar relaciones del código, consulta la [guía local de Playwright CLI y Graphify](docs/herramientas-locales.md). Son herramientas opcionales y no forman parte del CI.

## CI y despliegue

Cada app tiene un workflow de CI independiente: [API](.github/workflows/databi-server.yml) y [cliente](.github/workflows/databi-client.yml). Un cambio limitado a una app dispara su workflow; un cambio en los contratos, el lockfile o la configuración compartida dispara ambos. Los workflows no publican ni despliegan.

Configura cada proyecto del proveedor para apuntar a `DatabiAPP/DatabiApp`, con acceso al workspace completo y a su archivo de bloqueo. En Vercel, selecciona la carpeta de la app como **Root Directory**, habilita el acceso a archivos fuera de esa carpeta y usa estos comandos (ejecutables también desde la raíz):

| App | Instalación | Build |
| --- | --- | --- |
| API | `pnpm -w install --frozen-lockfile` | `pnpm -w exec turbo run build --filter=servidor...` |
| Cliente | `pnpm -w install --frozen-lockfile` | `pnpm -w exec turbo run build --filter=databi-app...` |

Configura las variables por proyecto. Para un build que use `SERVER_PROTECTION_BYPASS_SECRET`, evita publicar la caché de Turbo: Next puede guardar el valor en los rewrites generados.

El sufijo `...` del filtro incluye las dependencias de workspace de la app elegida. Así se compila su versión de SharedTypes sin compilar la otra app.

## Historial

Los commits originales se conservaron mediante `git subtree` sin squash: API `master` (`e905339`), cliente `master` (`fa3bedb`) y contratos `main` (`077848b`). Los contratos de moneda y configuración que ya consumen ambas apps se incorporaron desde el cambio `65d83ad` del repositorio de contratos. Usa `git log --first-parent --oneline` para localizar cada commit de importación y `git log <commit>^2` para consultar su historial original. Un log limitado a la carpeta importada no muestra los commits anteriores a la creación de ese prefijo.
