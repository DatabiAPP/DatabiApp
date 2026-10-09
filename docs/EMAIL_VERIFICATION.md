# Verificación de cuenta por correo electrónico

Ticket 7: confirmar que quien se registra controla realmente el correo, antes de activar la cuenta
(frena bots y correos falsos).

## Flujo

1. `POST /auth/register` crea usuario y empresa con `emailVerified: false` y **no abre sesión** (no hay
   cookie). Responde `201 { ok, verificationRequired: true, email }`.
2. El Server envía un correo con un enlace `FRONTEND_BASE_URL/auth/verify-email#token=...`. El token es
   aleatorio (256 bits), de un solo uso y vence a las 24 horas. En la base de datos solo se guarda su
   **hash SHA-256**; el token va en el *fragmento* (`#`), que el navegador no envía al servidor, así que no
   queda en logs de acceso ni en cabeceras `Referer`.
3. La página `/auth/verify-email` (pública) lee el token, lo quita de la barra de direcciones y llama a
   `POST /auth/verify-email`. Es POST para que escáneres de enlaces o precargas del correo no lo consuman.
   La verificación **no inicia sesión**: el usuario va a `/login`.
4. `POST /auth/login` con la contraseña correcta de una cuenta pendiente responde `403` con
   `code: AUTH_EMAIL_NOT_VERIFIED`; el Client muestra el aviso y un botón *Reenviar correo*. Con contraseña
   incorrecta sigue siendo el `401` genérico (no revela qué correos están registrados).
5. `POST /auth/resend-verification { email }` responde **siempre lo mismo** exista o no la cuenta. Genera
   un token nuevo (el anterior deja de servir) con un intervalo mínimo de 60 s entre envíos.

## Decisiones de seguridad

| Tema | Decisión |
| --- | --- |
| Token | `crypto.randomBytes(32)`, hash SHA-256 en BD, consumo atómico (`findOneAndUpdate`): dos usos simultáneos no pueden ganar ambos. |
| Entrada | El token debe tener la forma exacta (43 caracteres base64url); objetos/arrays (`{"$ne":null}`) se rechazan antes de tocar la BD. |
| Enlace | Se construye solo con `FRONTEND_BASE_URL` (https obligatorio en producción), nunca con la cabecera `Host`. |
| Correo | El nombre del negocio (lo escribe el usuario) se escapa en el HTML. |
| Enumeración | Reenvío con respuesta idéntica; el `403` de "sin verificar" solo se da tras acertar la contraseña. |
| Abuso | Registro 10/h por IP; reenvío 10/h por IP y 5/h por cuenta (contador en MongoDB); verificación 30 fallos/15 min por IP; cooldown de 60 s por cuenta. |
| Defensa en profundidad | `requireAuth` rechaza (401) una cuenta con `emailVerified === false` aunque tuviera cookie. |
| Google | `handleGoogleCallback` exige `email_verified === true` en el id_token de Google. |
| Correo "okupado" | Si alguien registra un correo ajeno y no lo confirma, el dueño real puede registrarse: se descarta la cuenta pendiente y su empresa vacía. Una cuenta verificada nunca se toca. |
| Proveedor caído | La cuenta se crea igual y puede pedir el reenvío (el cooldown se libera si el envío falló). |
| Sin proveedor | En producción, sin `RESEND_API_KEY` el registro responde `503` (no se crean cuentas imposibles de verificar). En desarrollo el correo se imprime en la consola del Server. |

## Cuentas anteriores (decisión explícita)

Las cuentas existentes **no tienen** el campo `emailVerified` y siguen entrando sin verificar nada: solo se
bloquea `emailVerified === false`, que únicamente reciben las cuentas creadas con este flujo. El campo
no tiene valor por defecto a propósito. Si más adelante se quiere exigirlo a todos, basta un script que
marque `emailVerified: false` (y envíe el correo) a las cuentas locales sin el campo.

## Configuración

| Variable | Uso |
| --- | --- |
| `RESEND_API_KEY` | API key de Resend. Obligatoria en producción. |
| `EMAIL_FROM` | Remitente en un dominio verificado en Resend (SPF/DKIM). |
| `FRONTEND_BASE_URL` | Base del enlace del correo. |

Sin dominio verificado en Resend solo se puede enviar al dueño de la cuenta de Resend. Para producción
hay que verificar un dominio y definir `EMAIL_FROM` con él; los pasos (panel de Resend, DNS, Vercel) están
en [`DEPLOY_SECURITY_CHECKLIST.md`](./DEPLOY_SECURITY_CHECKLIST.md), sección 1.1. La clave actual es de
solo envío (no puede administrar dominios), que es lo recomendable.

## Archivos

- Server: `utils/emailVerification.ts` (token, enlace), `utils/emailTemplates.ts`, `utils/mailer.ts`,
  `services/emailVerificationService.ts`, `services/authService.ts`, `services/userService.ts`,
  `controllers/authController.ts`, `routes/authRoutes.ts`, `middlewares/{rateLimiters,requireAuth}.ts`,
  `models/userModel.ts`. Pruebas: `tests/emailVerification.test.ts`.
- Client: `src/app/auth/verify-email/page.tsx`, `src/components/login/{VerifyEmailNotice,RegisterForm,LoginForm}.tsx`,
  `src/api/authService.ts`, `src/hooks/useInitialSessionSync.ts` (la página de verificación no redirige a `/login`).

## Límites conocidos

- Las cuentas pendientes no se purgan solas: quedan hasta que alguien las reemplace. Un cron de limpieza
  (usuarios `emailVerified: false` con más de 7 días) sería un siguiente paso.
- Registrar a propósito el correo de otra persona le envía un mensaje que ella no pidió (mitigado por los
  límites de arriba). Un CAPTCHA en el registro lo reduciría más.
- Un atacante puede re-registrar el correo de alguien con una cuenta pendiente y descartarla (solo afecta a
  cuentas que aún no se verificaron).
- La recuperación de contraseña (`PASSWORD_RESET.md`) reutiliza este mecanismo de tokens. Restablecer la contraseña de una cuenta pendiente también la deja verificada (recibir el correo prueba el control de la bandeja).