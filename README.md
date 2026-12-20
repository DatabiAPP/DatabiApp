# DatabiApp

Monorepo de Databi: API, cliente y contratos compartidos.

| Workspace | Nombre para filtros |
| --- | --- |
| [API](apps/databi-server) | `servidor` |
| [Cliente](apps/databi-client) | `databi-app` |
| [Contratos](packages/sharedtypes) | `@dyland.blue/databi-sharedtypes` |

## Desarrollo

1. Usa Node.js 24 LTS y pnpm 9.15.0. Con Corepack instalado, `corepack enable pnpm` habilita el ejecutable que necesita Turbo.
2. Copia el `.env.example` de cada app a `.env` **en esa misma carpeta**. Configura MongoDB y las claves de desarrollo en el entorno de la API. No copies secretos al entorno del cliente.
3. Desde la raíz:

   ```sh
   pnpm install --frozen-lockfile
   pnpm dev
   ```

El cliente escucha en `http://localhost:3000` y reenvía `/backend/*` a la API (`http://localhost:3001` por defecto). Para cambiar el puerto del cliente, define `PORT` en tu terminal antes de `pnpm dev`; para cambiar el de la API, configura `PORT` en su `.env` y actualiza `NEXT_PUBLIC_API_URL` en el cliente. Turbo compila los contratos antes de arrancar las apps y los recompila al editar sus fuentes. Ambas apps conservan el import `@ikxvxn/databi-sharedtypes`, que pnpm enlaza al workspace local sin publicar.

## Validación

```sh
pnpm build
pnpm typecheck
pnpm lint
pnpm test
```

## CI y despliegue

Cada app tiene un workflow de CI independiente. Un cambio en contratos, lockfile o configuración del monorepo dispara ambos. Los workflows no publican ni despliegan.

Configura cada proyecto del proveedor para apuntar a `DatabiAPP/DatabiApp`, con acceso al workspace completo y a su archivo de bloqueo. En Vercel, selecciona la carpeta de la app como **Root Directory**, habilita el acceso a archivos fuera de esa carpeta y usa estos comandos (ejecutables también desde la raíz):

| App | Instalación | Build |
| --- | --- | --- |
| API | `pnpm -w install --frozen-lockfile` | `pnpm -w exec turbo run build --filter=servidor...` |
| Cliente | `pnpm -w install --frozen-lockfile` | `pnpm -w exec turbo run build --filter=databi-app...` |

Configura las variables por proyecto. Para un build que use `SERVER_PROTECTION_BYPASS_SECRET`, evita publicar la caché de Turbo: Next puede guardar el valor en los rewrites generados.

## Historial

Los commits originales se conservaron mediante `git subtree` sin squash: API `master` (`e905339`), cliente `master` (`fa3bedb`) y contratos `main` (`077848b`). Los contratos de moneda y configuración que ya consumen ambas apps se incorporaron desde el cambio `65d83ad` del repositorio de contratos. Usa `git log --first-parent --oneline` para localizar cada commit de importación y `git log <commit>^2` para consultar su historial original. Un log limitado a la carpeta importada no muestra los commits anteriores a la creación de ese prefijo.
