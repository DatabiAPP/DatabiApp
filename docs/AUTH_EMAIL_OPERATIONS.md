# Operación de autenticación y correo

## Estado actual

La entrega de correo está **fuera del alcance de la POC** hasta discutirla con el
stakeholder. Este documento registra las decisiones necesarias para retomarla; no
autoriza crear secretos, verificar un dominio ni activar envíos reales.

Mientras tanto, el servidor puede ejecutar los flujos de autenticación con el
transporte de prueba. En desarrollo, sin `RESEND_API_KEY`, el enlace se imprime
en la consola y no se envía ningún correo.

## Decisiones pendientes con el stakeholder

- Proveedor de correo transaccional.
- Dominio y dirección remitente.
- Si se requiere una bandeja para responder a los usuarios.
- Si la verificación por correo será obligatoria durante la POC o si se definirá
  otro mecanismo controlado de habilitación.
- Ambiente en el que se autorizará una prueba real de entrega.

## Proveedor y variables por ambiente

La implementación actual tiene un adaptador para [Resend](https://resend.com/),
pero el proveedor todavía no está aprobado como decisión operativa de la POC.
Cuando se retome, `dev` y `prod` deben tener cuentas, dominios, bases de datos y
secretos separados.

| Variable            | Desarrollo                                                        | Producción                                                     |
| ------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------- |
| `RESEND_API_KEY`    | Opcional; sin ella el correo se imprime en la consola del Server. | Obligatoria. Debe pertenecer al proyecto Resend de producción. |
| `EMAIL_FROM`        | Opcional; el modo consola no requiere remitente.                  | Obligatoria. Debe usar un dominio verificado en Resend.        |
| `ADMIN_USER_EMAIL_VERIFICATION_REQUIRED` | Por defecto `false`: usuarios creados por admin quedan activos sin correo. | Por defecto `false` durante pruebas; cambiar a `true` para exigir y enviar verificación a cuentas creadas por admin. |
| `FRONTEND_BASE_URL` | Opcional; el valor por defecto es `http://localhost:3000`.        | Obligatoria para generar enlaces útiles y debe usar `https`.   |

No se deben copiar valores de `dev` a `prod`, ni registrar claves en el
repositorio o en esta documentación.

## Dominio y entrega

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
