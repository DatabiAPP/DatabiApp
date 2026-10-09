# Checklist de despliegue: endurecimiento de seguridad

Cambios que se publican juntos: secretos, cabeceras HTTP, CORS/CSRF, autenticación, rate limiting,
política de contraseñas, verificación de correo, recuperación de contraseña y validación contra inyección NoSQL.
Este documento es el procedimiento; el detalle de cada cambio está en
[`SECURITY_HEADERS.md`](./SECURITY_HEADERS.md), [`CORS_CSRF.md`](./CORS_CSRF.md),
[`AUTH_SESSIONS.md`](./AUTH_SESSIONS.md), [`RATE_LIMITING.md`](./RATE_LIMITING.md),
[`PASSWORD_POLICY.md`](./PASSWORD_POLICY.md), [`EMAIL_VERIFICATION.md`](./EMAIL_VERIFICATION.md),
[`PASSWORD_RESET.md`](./PASSWORD_RESET.md) y [`NOSQL_INJECTION.md`](./NOSQL_INJECTION.md). La protección
de los entornos Preview es una configuración del panel de Vercel, independiente de este despliegue:
ver [`PREVIEW_PROTECTION.md`](./PREVIEW_PROTECTION.md) (sección 6 de este documento).

> **Impacto en usuarios:** al publicar, todas las sesiones activas se cierran (la cookie anterior no
> tenía firma). Cada usuario tendrá que iniciar sesión una vez más. Conviene avisar y publicar en
> un horario de poco uso.

## Resumen: todo lo que hay que tocar a mano en Vercel / paneles externos

Orden sugerido. Cada punto se detalla en la sección indicada.

| # | Dónde | Acción | Sección |
| --- | --- | --- | --- |
| 1 | Resend (panel + DNS) | Añadir y **verificar el dominio** del remitente (SPF/DKIM). | 1.1 |
| 2 | Vercel → Server → Environment Variables | Crear `SESSION_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`; revisar `FRONTEND_BASE_URL`, `CORS_ALLOWED_ORIGINS`, `SESSION_COOKIE_SAMESITE`; borrar las variables sin uso. | 0 y 1 |
| 3 | Skyvia | Rotar el endpoint `4v65xnl0` que estuvo en el historial de git. | 2 |
| 4 | Vercel | Publicar el Server y, justo después, el Client. | 3 |
| 5 | Terminal | Ejecutar las verificaciones posteriores (incluye registrar una cuenta con un correo real). | 4 |
| 6 | Vercel → Client y Server → Deployment Protection | Activar *Vercel Authentication* y el secreto de bypass; aislar variables de Preview. | 6 |
| 7 | GitHub | Confirmar que los dos repositorios son privados. | 6 |

Los cambios 1 y 2 deben estar hechos **antes** de publicar: sin `RESEND_API_KEY` el registro responde
`503`, y sin dominio verificado los correos de verificación solo llegan al dueño de la cuenta de Resend.

## 0. Qué es `SESSION_SECRET` y dónde se configura

Es una contraseña interna del **Server** con la que se firma la cookie de sesión. Es **nueva** y
**obligatoria**: si falta, el Server no arranca y todas las peticiones fallan.

1. Generar un valor (en cualquier terminal con Node):
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
2. En Vercel: proyecto **DATABI-Server** → *Settings* → *Environment Variables* → *Add*.
   - Name: `SESSION_SECRET`
   - Value: el texto generado (64 caracteres).
   - Environments: **Production** y **Preview**, con un valor **distinto en cada uno**.
3. Las variables solo aplican a despliegues nuevos: hay que publicar (o *Redeploy*) después de
   crearla.

Reglas: mínimo 32 caracteres, nunca en git ni en chats, no reutilizar la de otro entorno.
Cambiarla más adelante cierra todas las sesiones.

## 1. Variables de entorno del Server (Vercel → DATABI-Server)

| Variable | Acción |
| --- | --- |
| `SESSION_SECRET` | **Crear** (sección 0). Bloquea el despliegue si falta. |
| `ENCRYPTION_KEY`, `ENCRYPTION_IV` | Verificar que existan: 64 y 32 caracteres hexadecimales. **No cambiarlas**: dejarían ilegibles las conexiones ya guardadas. |
| `FRONTEND_BASE_URL` | Debe ser la URL `https` del Client en producción. |
| `CORS_ALLOWED_ORIGINS` | Solo si hay otros dominios del Client (preview, staging), con `https://` y separados por coma. |
| `SESSION_COOKIE_SAMESITE` | **Borrarla si existe con valor `none`**: anula el valor seguro por defecto (`lax`). |
| `SESSION_COOKIE_SECURE` | Opcional: en producción la cookie ya es siempre `Secure`. |
| `RESEND_API_KEY` | **Obligatoria** (verificación de correo). Sin ella el registro responde `503`. API key de Resend con permiso de envío. |
| `EMAIL_FROM` | **Obligatoria en la práctica**: remitente de un dominio **verificado en Resend** (SPF/DKIM), p. ej. `Databi <no-reply@tu-dominio.com>`. Sin ella se usa `onboarding@resend.dev`, que solo entrega al dueño de la cuenta de Resend. |
| `METABASE_URL`, `METABASE_USERNAME`, `METABASE_PASSWORD`, `METABASE_SECRET_KEY`, `BLOB_STORE_ID` | **Borrar si existen**: ningún código las lee. |
| `RATE_LIMIT_DISABLED` | Opcional. **Interruptor de emergencia**: `true` apaga todos los límites de tasa. No definirla salvo que un límite afecte a usuarios reales. |
| `RATE_LIMIT_USER_PER_MIN`, `RATE_LIMIT_ANON_PER_MIN` | Opcionales (por defecto 600 y 120). Solo para ajustar. |
| `AUTH_MIN_RESPONSE_MS` | Opcional (por defecto 1500). Tiempo mínimo de respuesta de *forgot-password* y *resend-verification* para que el reloj no delate qué correos existen. Solo bajarlo en pruebas. |

Rate limiting no necesita nada más: los contadores usan la misma base de datos y la colección
`rate_limits` (con su índice TTL) se crea sola en el primer uso.

El resto (`MONGO_URI`, `TENANT_CLUSTER_URI`, `GEO_MONGO_URI`, `GOOGLE_*`, `CRON_SECRET`,
`BLOB_READ_WRITE_TOKEN`) no cambia. La lista completa está en `DATABI-Server/.env.example`.

Antes de publicar: en Resend, verificar el dominio del remitente (registros DNS que indica el panel) y comprobar que `FRONTEND_BASE_URL` es la URL `https` pública del Client: el enlace del correo se construye con ella.

Client (Vercel → DATABI-Client): no requiere variables nuevas.

Server: la validación usa la dependencia nueva `zod` (ya en `package.json`/`package-lock.json`); Vercel la instala sola en el build. No hay variables de entorno nuevas para la protección NoSQL.

## 1.1 Correo de verificación: configurar Resend (antes de publicar)

La clave `RESEND_API_KEY` que se usa hoy es de **solo envío** (Resend responde `401 restricted_api_key`
a cualquier otra operación): es lo correcto, no hace falta una más amplia. Pero con ella no se puede
administrar dominios; eso se hace en el panel de Resend.

1. Resend → **Domains** → **Add Domain** con el dominio desde el que se enviará (por ejemplo
   `databi.cr` o un subdominio como `mail.databi.cr`; un subdominio aísla la reputación del
   dominio principal).
2. Resend muestra los registros DNS que hay que crear (SPF, DKIM y, si lo pide, MX/DMARC). Crearlos en el
   proveedor de DNS del dominio. Tardan de minutos a unas horas.
3. Esperar a que el dominio aparezca como **Verified** (botón *Verify DNS Records* si hace falta).
4. En Vercel (Server), definir `EMAIL_FROM` con un remitente de ese dominio, por ejemplo
   `Databi <no-reply@databi.cr>`. El dominio de `EMAIL_FROM` **debe** ser el verificado.
5. Comprobar que `FRONTEND_BASE_URL` (Server) es la URL `https` pública del Client: el enlace del correo
   se arma con ella y, en producción, se rechaza si no es `https`.
6. Si la API key actual no es de producción, crear en Resend una nueva (*Sending access*, limitada al
   dominio verificado) y usar esa en Vercel. No reutilizar la de pruebas.

Cómo saber si falló:

- El registro responde `201` aunque el correo no salga (la cuenta se crea y puede pedir el reenvío). El
  motivo queda en los logs del Server como `[email-verification] No se pudo enviar el correo...`
  con el detalle de Resend (`403 domain is not verified`, `422 invalid from`, etc.).
- Sin `RESEND_API_KEY` en producción el registro responde `503`.

Hasta que el dominio esté verificado, el único destinatario posible es el dueño de la cuenta de
Resend (con `onboarding@resend.dev`). Para la prueba del punto 5 del resumen usar ese correo, o
esperar a tener el dominio verificado.

## 2. Acción fuera del código: rotar el endpoint de Skyvia

La URL `https://connect.skyvia.com/4v65xnl0` estuvo en `mockup_simple/externalDbs.json`
y **sigue en el historial de git**. El endpoint de Skyvia no tiene más autenticación que la URL, así
que equivale a una credencial. En el panel de Skyvia (*Endpoints*) hay que desactivarlo o crear
uno nuevo. Hacerlo aunque hoy responda `400`.

## 3. Orden de publicación

1. Crear/ajustar las variables de la sección 1.
2. **Publicar el Server** y esperar a que termine.
3. **Publicar el Client** inmediatamente después.

Publicarlos casi a la vez evita una ventana donde la impresión de reportes no se dispara sola
(el Client nuevo ya no tiene el script inline; el Server nuevo ya no lo envía). La ventana de
impresión abre igual y se puede imprimir manualmente.

## 4. Verificación después de publicar

Sustituir `$API` por la URL del Server y `$CLIENT` por la del Client.

```bash
# --- Autenticación: sin cookie todo debe dar 401 ---
curl -i $API/companies/000000000000000000000001            # 401
curl -i $API/external-dbs/000000000000000000000001         # 401
curl -i $API/table-data/000000000000000000000001/X         # 401
# Públicas: 200
curl -i $API/
curl -i $API/geo/provincias

# --- CORS ---
curl -i -H "Origin: https://evil.example" $API/                          # 403, sin Access-Control-*
curl -i -X OPTIONS -H "Origin: https://evil.example" \
     -H "Access-Control-Request-Method: DELETE" $API/external-dbs/x      # 403
curl -i -H "Origin: $CLIENT" $API/                                       # 200 + Access-Control-Allow-Origin
curl -i -H "Origin: http://localhost:3000" $API/                         # 403 en producción

# --- Cabeceras de seguridad ---
curl -I $CLIENT/login   # Content-Security-Policy (con nonce), Strict-Transport-Security,
                        # X-Frame-Options: DENY, X-Content-Type-Options, Referrer-Policy,
                        # Permissions-Policy; sin X-Powered-By
curl -I $API/           # Content-Security-Policy: default-src 'none'; ...

# --- Rate limiting: 10 intentos fallidos con la misma cuenta y el 11.º da 429 ---
for i in $(seq 1 11); do
  curl -s -o /dev/null -w "%{http_code}\n" -X POST $API/auth/login \
    -H "Content-Type: application/json" -d '{"email":"prueba@example.com","password":"mala"}'
done                    # 401 ×10, luego 429 (con Retry-After y un JSON con "error")
```

En el navegador, con el Client en producción:

- [ ] Iniciar sesión con email y contraseña.
- [ ] Iniciar sesión con Google (la primera vez durante el despliegue puede fallar una vez: reintentar).
- [ ] Abrir *Listados generales*, elegir fuente y tabla: cargan datos.
- [ ] Abrir un reporte, ejecutarlo, **Exportar → Imprimir reporte**: abre la ventana y el diálogo de impresión.
- [ ] Consola del navegador sin mensajes de `Content Security Policy`.
- [ ] Un usuario con cookie anterior es devuelto a `/login` (no queda en una pantalla con errores).
- [ ] Un usuario normal puede iniciar sesión varias veces y navegar sin recibir `429`.
- [ ] Registro: una contraseña débil (`Password123!`) se rechaza en el formulario y en el Server (400); una fuerte crea la cuenta. Los usuarios existentes siguen entrando con su contraseña actual. Ver [`PASSWORD_POLICY.md`](./PASSWORD_POLICY.md).
- [ ] Verificación de correo: registrar una cuenta con un correo real propio; llega el mensaje (revisar spam); el enlace abre `/auth/verify-email` y confirma; antes de confirmar, iniciar sesión da el aviso con el botón *Reenviar*; después, entra. Ver [`EMAIL_VERIFICATION.md`](./EMAIL_VERIFICATION.md).
- [ ] Las cuentas existentes siguen iniciando sesión sin verificar nada (no se les exige).
- [ ] Recuperación de contraseña: en *Olvidé mi contraseña* pedir el enlace con un correo propio y con uno inexistente (mismo mensaje en ambos); el enlace abre `/auth/reset-password`, una contraseña débil no deja enviar, una fuerte la cambia; la sesión que tenías abierta se cierra y entras con la nueva. Ver [`PASSWORD_RESET.md`](./PASSWORD_RESET.md).
- [ ] Inyección NoSQL: `curl -X POST $API/auth/login -H "Content-Type: application/json" -d '{"email":{"$ne":null},"password":{"$ne":null}}'` responde `400` con `code: VALIDATION_ERROR` y sin cookie. En *Listados generales* el buscador trata `.` y `(` como texto literal. Ver [`NOSQL_INJECTION.md`](./NOSQL_INJECTION.md).
- [ ] En los logs de Vercel del Server, comprobar qué IP ve (`req.ip`): si todas las peticiones
      llegan con la misma IP (por el proxy del Client), los límites *por IP* de usuarios sin sesión
      son compartidos. Los usuarios con sesión y los inicios correctos no dependen de ella. Si algún
      límite afecta a usuarios reales, activar `RATE_LIMIT_DISABLED=true` y redesplegar.

## 5. Si hay que revertir

- Revertir el Server restaura el código anterior, pero las cookies firmadas no las entiende: los
  usuarios vuelven a iniciar sesión (no hay pérdida de datos).
- Revertir el Client no requiere nada más.
- Si se revierte el Server, las cuentas que quedaron pendientes de verificar (`emailVerified: false`)
  podrían iniciar sesión con el código anterior, que no mira ese campo. Es un hueco acotado a las cuentas
  creadas durante la ventana; volver a publicar el Server nuevo lo cierra.
- Quitar `SESSION_SECRET` **no** es una forma de revertir: el Server nuevo no arranca sin ella.

## 6. Entornos Preview (configuración del panel, se hace una sola vez)

No depende de este despliegue, pero es parte de la misma meta. Detalle completo en
[`PREVIEW_PROTECTION.md`](./PREVIEW_PROTECTION.md).

- [ ] **Client y Server**: Settings → Deployment Protection → *Vercel Authentication* con alcance
      *Standard Protection*.
- [ ] **Server**: crear un secreto en *Protection Bypass for Automation*.
- [ ] **Client**: variable `SERVER_PROTECTION_BYPASS_SECRET` (solo ámbito Preview) con ese secreto y
      volver a desplegar el Preview. Sin esto, un Client en Preview no podrá llamar al Server protegido.
- [ ] **Server**: las variables de ámbito *Preview* (`MONGO_URI`, `TENANT_CLUSTER_URI`,
      `GEO_MONGO_URI`, `SESSION_SECRET`, `ENCRYPTION_*`, `CRON_SECRET`, `BLOB_READ_WRITE_TOKEN`) son
      **distintas** de las de producción y apuntan a recursos de pruebas.
- [ ] Verificar: `node scripts/check-preview-protection.mjs <url-preview-client> <url-preview-server>`
      (debe dar salida 0) y `--expect-public <dominio-de-produccion>` (salida 0).
- [ ] Confirmar en GitHub que los dos repositorios son privados.

## 7. Seguimiento (no bloquea este despliegue)

- Publicar `@ikxvxn/databi-sharedtypes` con las correcciones de campos de QuickBooks y retirar el
  workaround según [`QUICKBOOKS_SKYVIA_NON_SELECTABLE_FIELDS.md`](./QUICKBOOKS_SKYVIA_NON_SELECTABLE_FIELDS.md).
- Pendientes de seguridad listados en `AUTH_SESSIONS.md`: roles, SSRF en `pingByDbURL` y orden de los
  parsers de body. (La revocación de sesiones ya existe para el cambio de contraseña, ver `PASSWORD_RESET.md`.)
- Contraseñas: las cuentas existentes con contraseñas débiles no se re-validan. Ya existe la recuperación de
  contraseña (`PASSWORD_RESET.md`), que aplica la misma política; no obliga a nadie a cambiarla.
- Cifrado de `endpointUrl`: usa AES-256-CBC con un IV fijo (el mismo texto da siempre el mismo
  cifrado). Requiere re-cifrar los datos existentes, por eso se trata como un ticket aparte.
