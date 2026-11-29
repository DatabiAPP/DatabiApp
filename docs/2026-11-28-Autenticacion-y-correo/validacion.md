# Validación: Autenticación y correo de cuenta

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Evidencia y criterios de aceptación

- **Pruebas locales:** `npm test` pasó (203/203), con pruebas de ingreso/invitación, política de contraseñas, verificación y recuperación que no acreditan un proveedor real.
- **Confirmado en navegador:** se abrieron ingreso, registro y recuperación del despliegue oficial. No hubo envíos ni flujo autenticado. Para validar entrega, usar un buzón de prueba y comprobar expiración, rechazo de reutilización y respuesta genérica de recuperación.
- **Regresión del merge:** `node --import tsx --test` sobre [autenticación](../../tests/authFlow.test.ts), [verificación](../../tests/emailVerification.test.ts), [recuperación](../../tests/passwordReset.test.ts), [guard](../../tests/passwordGuard.test.ts) y las pruebas de autorización y sincronización: 60/60 en Windows, Node.js 22, redirigiendo el alias de SharedTypes al build local. No se verificaron DNS ni entrega del proveedor en un ambiente real.
