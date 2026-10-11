# CORS y defensas contra CSRF

## Qué hace y qué NO hace CORS

CORS decide si **un navegador** deja que una página de otro sitio lea la respuesta de la API.
No es control de acceso: `curl`, un script o cualquier cliente que no sea un navegador
ignoran CORS por completo. Quién puede llamar a la API lo decide la **autenticación**, no
CORS (ver "Pendiente" al final).

## Capas implementadas (Server)

| Capa | Dónde | Qué hace |
| --- | --- | --- |
| Lista de orígenes | `utils/corsConfig.ts` | Solo el dominio oficial + `FRONTEND_BASE_URL` + `CORS_ALLOWED_ORIGINS`. En producción solo `https`, se ignora `*` y no existe `localhost`. |
| Rechazo | `utils/corsConfig.ts` | Un origen ajeno recibe **403** (antes 500). El preflight se cachea 10 min. |
| Guard anti-CSRF | `middlewares/csrfGuard.ts` | Un `POST/PUT/PATCH/DELETE` debe venir de un origen permitido. Sin `Origin` mira `Referer` y luego `Sec-Fetch-Site: cross-site`. Es independiente de CORS. |
| Cookie de sesión | `controllers/authController.ts` | `HttpOnly`, `SameSite=Lax` por defecto y `Secure` siempre en producción. |
| `state` de Google | `utils/oauthState.ts` | El `state` va a Google y a una cookie `HttpOnly` de 10 min y un solo uso; el callback exige que coincidan (403 si no). |

`SameSite=Lax` basta porque el Client llama al backend por el rewrite same-origin
`/backend` (ver `next.config.ts`), de modo que la cookie es first-party. No usar `none`.

## Agregar un dominio (preview, staging)

1. Agregarlo a `CORS_ALLOWED_ORIGINS` en Vercel (separado por comas, con `https://`).
2. No tocar `vercel.json`: ya no responde preflights. Los responde Express con la misma lista,
   así hay una sola fuente de verdad.

## Cómo verificar tras un despliegue

```bash
API=https://<dominio-del-server>
# Origen ajeno: 403 y sin cabeceras CORS
curl -i -H "Origin: https://evil.example" $API/
# Preflight ajeno: 403
curl -i -X OPTIONS -H "Origin: https://evil.example" -H "Access-Control-Request-Method: DELETE" $API/external-dbs/x
# Origen oficial: 200 con Access-Control-Allow-Origin
curl -i -H "Origin: https://databi-client-gamma.vercel.app" $API/
# localhost ya no debe pasar en producción: 403
curl -i -H "Origin: http://localhost:3000" $API/
```

Revisar también en Vercel que **no** exista `SESSION_COOKIE_SAMESITE=none`: esa variable
anula el valor por defecto.

## Despliegue

- Las cookies de sesión ya emitidas no cambian; se renuevan con `SameSite=Lax` en el siguiente
  `GET /auth/session`.
- El login con Google en curso al momento del despliegue falla una vez (no existe la cookie de
  `state`); basta con reintentar.

## Autenticación

CORS y CSRF protegen al navegador; quién puede llamar a la API lo decide la autenticación y la
autorización, descritas en [AUTH_SESSIONS.md](./AUTH_SESSIONS.md).
