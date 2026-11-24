# Operación de autenticación y correo

## Estado actual

El Server soporta dos transportes detrás de `sendMail`: Resend por API HTTP
(predeterminado) y Gmail SMTP temporal. No se guardan secretos en el repositorio;
la cuenta Gmail y su contraseña de aplicación deben configurarse como secretos
del ambiente que enviará correo.

En desarrollo, si faltan las credenciales del proveedor seleccionado, el enlace
se imprime en la consola del Server en vez de enviar correo.

## Decisiones pendientes con el stakeholder

- Si Gmail SMTP se usará solo para la incorporación inicial o también en producción a largo plazo.
- Dominio y dirección remitente.
- Si se requiere una bandeja para responder a los usuarios.
- Si la verificación por correo será obligatoria durante la POC o si se definirá
  otro mecanismo controlado de habilitación.
- Ambiente en el que se autorizará una prueba real de entrega.

## Proveedor y variables por ambiente

Resend sigue siendo la opción recomendada para producción cuando haya un dominio
remitente propio y verificado. Gmail SMTP permite una prueba temporal de bajo
volumen mientras tanto. Mantener proveedores y secretos separados entre `dev`,
`preview` y `prod`.

| Variable | Resend | Gmail SMTP |
| --- | --- | --- |
| `EMAIL_PROVIDER` | `resend` (predeterminado) | `gmail-smtp` |
| `RESEND_API_KEY` | Obligatoria en producción; debe pertenecer al proyecto Resend correcto. | No se usa |
| `EMAIL_FROM` | Obligatoria; dominio verificado en Resend (SPF/DKIM). | No se usa; el `from` usa `GMAIL_USER` |
| `GMAIL_USER` | No se usa | Obligatoria; dirección de la cuenta remitente |
| `GMAIL_APP_PASSWORD` | No se usa | Obligatoria; contraseña de aplicación, no la contraseña normal |
| `ADMIN_USER_EMAIL_VERIFICATION_REQUIRED` | `true` envía verificación a cuentas creadas por admin. | Igual |
| `FRONTEND_BASE_URL` | Obligatoria en producción para enlaces HTTPS. | Igual |

No se deben copiar valores de `dev` a `prod`, ni registrar claves en el
repositorio o en esta documentación.

## Dominio y entrega

### Gmail SMTP temporal

1. Usar una cuenta dedicada al proyecto y activar 2-Step Verification.
2. Crear una contraseña de aplicación desde Google Account; no usar la contraseña normal.
3. Configurar `EMAIL_PROVIDER=gmail-smtp`, `GMAIL_USER` y `GMAIL_APP_PASSWORD` en Vercel.
4. Usar el remitente de esa misma cuenta. El transporte usa SMTP `smtp.gmail.com:465`
   con TLS y espera la respuesta antes de finalizar la petición.
5. Probar primero en Preview con una bandeja controlada y comprobar el enlace de verificación.

Gmail personal tiene límites antiabuso y no es una cola transaccional con reintentos.
Usarlo solo para un volumen pequeño y temporal; Vercel recomienda APIs HTTP para producción.
La creación de usuarios de empresa usa una invitación: no se pide ni se envía una contraseña
inicial. El destinatario crea su contraseña y verifica el correo desde un enlace de un solo uso.

### Resend con dominio propio

Antes de probar el registro con una cuenta controlada:

1. Añadir el dominio remitente al proyecto de Resend del ambiente.
2. Publicar los registros SPF y DKIM que Resend entregue para ese dominio.
3. Configurar `EMAIL_FROM` con un remitente de ese dominio, por ejemplo
   `Databi <no-reply@dominio-autorizado.example>`.
4. Confirmar que `RESEND_API_KEY` pertenece al mismo ambiente y proyecto.
5. Registrar una cuenta de prueba y verificar que el mensaje llega, que el
   enlace contiene el token en el fragmento (`#token=...`) y que el segundo uso
   del enlace es rechazado.

El remitente `onboarding@resend.dev` solo sirve para pruebas limitadas de la
cuenta de Resend y no es una configuración válida para la entrega general en
producción.

## Comportamiento esperado

- Registro, reenvío y recuperación no revelan si un correo existe.
- El autorregistro público sigue requiriendo verificación por correo.
- Las cuentas creadas por admin no requieren verificación mientras
  `ADMIN_USER_EMAIL_VERIFICATION_REQUIRED=false`; pasan a requerirla cuando se configura `true`.
- Una cuenta pendiente no puede iniciar sesión localmente.
- Un fallo de transporte elimina el `sentAt` provisional y permite reintentar
  sin esperar el cooldown.
- Google requiere correo verificado, dominio permitido y usuario previamente
  provisionado; no crea compañías automáticamente.
- Las pruebas automatizadas sustituyen el transporte y no envían correo real:

```powershell
node --import tsx --test tests/emailVerification.test.ts tests/passwordReset.test.ts tests/authFlow.test.ts
```
