# Requerimientos: Autenticación y correo de cuenta

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Alcance, decisiones y contexto

El registro personal no asigna permisos de empresa. Las respuestas de autenticación se marcan sin caché; recuperación y verificación usan tokens con expiración y consumo de un solo uso. El correo de cuenta no implementa envío de reportes.

Trazabilidad: ERS §3.1–3.4.

### Política de cuenta y entrega

- El [guard de contraseñas](../../utils/passwordGuard.ts) aplica las reglas de SharedTypes al alta y a las contraseñas nuevas. El [cambio autenticado](../../routes/authRoutes.ts) y la recuperación son flujos distintos. La política no se reaplica al iniciar sesión con una contraseña existente.
- El [mailer](../../utils/mailer.ts) usa Resend por defecto y admite Gmail SMTP. Mantener remitente y secretos separados por ambiente; las pruebas locales usan un transporte simulado. En desarrollo sin credenciales se puede registrar un enlace en vez de enviarlo; no se toma eso como entrega.
- La invitación no incluye una contraseña inicial: la cuenta y la asignación se crean al aceptar el enlace y establecer una contraseña. Un aviso por DNS no equivale a comprobar el buzón; lo confirma el uso del enlace. La autorización de la invitación pertenece al [paquete de aislamiento](../2026-11-28-Aislamiento-multiempresa/requerimientos.md).
