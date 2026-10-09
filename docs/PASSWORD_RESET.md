# Recuperación segura de contraseña

Ticket 8: permitir recuperar el acceso sin revelar si un correo existe (anti-enumeración) y sin abrir
puertas nuevas al atacante.

## Flujo

1. En el login, *Olvidé mi contraseña* abre un formulario que pide el correo
   (`POST /auth/forgot-password { email }`).
2. El Server responde **siempre lo mismo** (mismo cuerpo, mismo estado `200` y mismo tiempo mínimo) exista o
   no la cuenta, sea de Google o local. Solo si la cuenta existe y tiene contraseña se envía un correo con
   `FRONTEND_BASE_URL/auth/reset-password#token=...`.
3. La página `/auth/reset-password` (pública) lee el token, lo quita de la barra de direcciones y pide la
   contraseña nueva con el medidor de fuerza de [`PASSWORD_POLICY.md`](./PASSWORD_POLICY.md).
   `POST /auth/reset-password { token, password }` cambia la contraseña. **No inicia sesión**: el usuario
   entra por `/login`.
4. Al cambiarla: se cierran todas las sesiones abiertas y se envía un aviso *«Tu contraseña fue cambiada»*
   (sin enlaces, para que nadie lo use de señuelo).
5. Un enlace vencido o usado lleva a *Solicitar un enlace nuevo* (`/login?recover=1`).

## Decisiones de seguridad

| Tema | Decisión |
| --- | --- |
| Anti-enumeración | Cuerpo idéntico y tiempo mínimo de respuesta de 1500 ms (`AUTH_MIN_RESPONSE_MS`) para que el reloj no delate si se envió un correo. Verificado: 1684 / 1586 / 1577 ms para cuenta real / inexistente / solo Google. Aplica también a `resend-verification`. |
| Cuentas solo Google | No reciben enlace (no tienen contraseña); la respuesta es igual a la de una cuenta inexistente. |
| Token | 256 bits aleatorios; en BD solo su hash SHA-256; vence a la **1 hora** (el de verificación dura 24 h); un solo uso. Pedir otro invalida el anterior. |
| Fragmento `#` | El token no viaja al servidor ni queda en logs ni en `Referer`. |
| Entrada | El token debe tener la forma exacta; objetos/arrays (`{"$ne":null}`) se rechazan antes de la BD. La contraseña debe ser un string. |
| Política | La contraseña nueva pasa `assertPasswordPolicy` con el contexto de **esa cuenta** (su correo y nombre): no puede contenerlos. Si se rechaza, **el enlace no se consume** y se puede corregir. |
| Reutilización | La contraseña nueva no puede ser igual a la actual. |
| Consumo atómico | La validación va antes; el consumo del token y el cambio son una sola operación (`findOneAndUpdate` con el hash y la expiración en el filtro), así que si llegan dos peticiones solo una gana. |
| Sesiones | `sessionsValidAfter` en el usuario: `requireAuth` y `/auth/session` descartan toda cookie emitida antes. La fecha de emisión se deriva de `expiresAt − 7 días`, así que no hay que cambiar el formato de la cookie. Falla cerrado si la fecha es ilegible. |
| Bloqueo por intentos | Se reinicia `loginTries`. El contador de login por cuenta (10 fallos / 15 min) sigue su curso. |
| Cuenta sin verificar | Restablecer la contraseña también la verifica: recibir el correo prueba el control de la bandeja. |
| Abuso | `forgot-password`: 10 / hora por IP y 5 / hora por cuenta (contador en MongoDB) + espera de 60 s entre envíos. `reset-password`: 30 fallos / 15 min por IP. |
| Proveedor caído | Se registra el error y la respuesta sigue siendo la genérica; el cooldown se libera para poder reintentar. |
| Enlaces | Se construyen solo con `FRONTEND_BASE_URL` (https obligatorio en producción), nunca con la cabecera `Host`. |

## Archivos

- Server: `services/passwordResetService.ts`, `utils/sessionRevocation.ts`, `utils/emailTemplates.ts`
  (`passwordResetEmail`, `passwordChangedEmail`), `controllers/authController.ts`, `routes/authRoutes.ts`,
  `middlewares/{rateLimiters,requireAuth}.ts`, `models/userModel.ts` (`passwordReset`, `passwordChangedAt`,
  `sessionsValidAfter`). Pruebas: `tests/passwordReset.test.ts`.
- Client: `src/components/login/ForgotPasswordForm.tsx`, `src/app/auth/reset-password/page.tsx`,
  `src/app/login/page.tsx`, `src/components/login/LoginForm.tsx`, `src/api/authService.ts`,
  `src/hooks/useInitialSessionSync.ts` (las páginas públicas de `/auth` no redirigen a `/login`).

## Configuración

Usa las mismas variables que la verificación de correo (`RESEND_API_KEY`, `EMAIL_FROM`,
`FRONTEND_BASE_URL`): ver [`DEPLOY_SECURITY_CHECKLIST.md`](./DEPLOY_SECURITY_CHECKLIST.md), sección 1.1.
Sin proveedor de correo en producción el envío falla y solo queda el registro en los logs
(`[password-reset] No se pudo enviar el correo...`); el usuario ve el mensaje genérico.

## Límites conocidos

- El tiempo mínimo de 1500 ms iguala los casos normales; si Resend tarda mucho más, esa petición
  concreta sí será más lenta que las demás.
- Si el correo del usuario está comprometido, quien lo controle puede restablecer la contraseña: es
  inherente a esta recuperación. Un segundo factor (TOTP) sería el siguiente paso.
- No hay cambio de contraseña con la sesión iniciada ni botón de *cerrar todas las sesiones*.
- Las cuentas de Google no pueden fijar una contraseña por este flujo.
- Una solicitud no avisa al dueño de la cuenta; solo el cambio efectivo envía aviso.
