# Sesiones, autenticación y autorización

## Cómo funciona

1. **Cookie firmada.** Al iniciar sesión el Server emite `databi_session` con el formato
   `<sesión en base64url>.<firma HMAC-SHA256>`, firmada con `SESSION_SECRET`
   (`utils/sessionToken.ts`). Sin esa clave nadie puede fabricar ni alterar una sesión. Una
   cookie sin firma, alterada, expirada o con el formato antiguo se trata como "sin sesión".
2. **`requireAuth`** (`middlewares/requireAuth.ts`) valida la cookie y además **relee del usuario
   sus empresas y roles desde la base de datos**. La cookie solo prueba *quién* es; a qué tiene
   acceso lo dice la base. Así una empresa recién creada se ve de inmediato, un acceso revocado se
   respeta y un usuario eliminado deja de entrar aunque su cookie siga vigente.
3. **Autorización por empresa.** Estar autenticado no basta: cada recurso se verifica contra las
   empresas del usuario (`utils/authorizationUtils.ts`).

## Qué es público y qué no

| Ruta | Acceso |
| --- | --- |
| `GET /`, `/auth/*` | Público (login, registro, Google, sesión, logout) |
| `GET /geo/*` | Público (lo usa el formulario de registro) |
| `GET /external-dbs/cron/full-sync` | Público, protegido por `CRON_SECRET` |
| Todo lo demás | Requiere sesión (`routes/routes.ts`, `routes/externalDbRoutes.ts`) |

## Autorización: dónde se aplica

- **Por URL**, con `router.param(...)` (`middlewares/authorize.ts`): cualquier ruta con `:id` /
  `:companyId` / `:externalDbId` verifica pertenencia **antes** del handler. Una ruta nueva con esos
  parámetros queda protegida sin hacer nada.
- **Por body o query**, dentro del controlador: crear conexiones (`companyId`), sincronizar
  (`externalDbId`), crear y listar parámetros (`externalDbId`, `externalDbIds`). Estos no pueden
  resolverse por URL; si agregas un endpoint que reciba un id de empresa/conexión en el body,
  llama a `assertUserOwnsCompany` / `assertUserOwnsExternalDb`.
- **Asignación masiva:** `PUT /companies/:id` ignora `dataDbName`, `externalDbs`,
  `accessibleTables`, `_id` y `createdAt`; `PUT /external-dbs/:id` ignora `companyId`. Si no, un
  usuario podría apuntar su empresa a la base de datos de otra.
- `POST /companies/by-ids` devuelve solo las empresas del usuario.

## `SESSION_SECRET`

- Obligatoria y de al menos 32 caracteres: el Server no arranca sin ella (`utils/envRules.ts`).
- Distinta en cada entorno y nunca compartida:
  `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
- **Cambiarla cierra todas las sesiones.**

## Despliegue

1. Definir `SESSION_SECRET` en Vercel (Production y Preview) **antes** de desplegar el Server.
2. Al publicar, todas las sesiones existentes dejan de ser válidas (la cookie anterior no tenía
   firma). Los usuarios vuelven a `/login` automáticamente: el Client lo hace si
   `/auth/session` dice que no hay sesión, o si cualquier llamada devuelve `401`
   (`handleUnauthorized` en `src/api/apiClient.ts`, que además limpia la cookie marcador).
3. Scripts que llamaban a la API sin sesión (p. ej. `mockup_simple/seed_via_routes.ts`) ya no
   funcionan: necesitan una cookie de sesión válida.

## Para auditar

Sin cookie, cualquier ruta protegida debe responder `401`:

```bash
curl -i $API/companies/<id>            # 401
curl -i $API/external-dbs/<id>         # 401
curl -i $API/table-data/<id>/<tabla>   # 401
```

## Pendiente (no incluido en este cambio)

- **Roles:** todos los usuarios tienen `roles: ['admin']` y ninguna ruta distingue roles; cualquier
  miembro de una empresa puede borrarla (`DELETE /companies/:id`).
- **`GET /external-dbs/pingByDbURL`** hace que el servidor consulte una URL que elige el
  usuario: ahora exige sesión, pero conviene validar el destino (SSRF).
- **Parsers de body antes de la autenticación:** `express.json` se ejecuta antes que `requireAuth`
  (hasta 10 MB en las rutas grandes). El límite general de tasa ya corre antes del parser (ver
  [RATE_LIMITING.md](./RATE_LIMITING.md)), pero conviene autenticar primero o limitar más.
- **Revocación de sesiones:** al restablecer la contraseña se cierran todas las sesiones abiertas (`sessionsValidAfter`, ver [PASSWORD_RESET.md](./PASSWORD_RESET.md)), y /auth/session y equireAuth leen ese dato de la base. Sigue sin haber un botón de *cerrar todas mis sesiones* ni revocación por dispositivo; un usuario eliminado o sin acceso se corta al instante.
