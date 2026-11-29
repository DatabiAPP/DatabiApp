# Plan: Autenticación y correo de cuenta

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación vigente

1. Las [rutas de autenticación](../../routes/authRoutes.ts) exponen ingreso local, Google, sesión y cierre de sesión.
2. [Verificación](../../services/emailVerificationService.ts) gestiona la comprobación de correo; las rutas también aceptan invitaciones.
3. [Recuperación](../../services/passwordResetService.ts) emite y consume tokens de restablecimiento; el [mailer](../../utils/mailer.ts) entrega los mensajes de cuenta cuando está configurado.
