# Plan: Acceso y empresa activa

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación vigente

1. El [formulario](../../src/components/login/LoginForm.tsx) ofrece ingreso, registro y recuperación; el [registro](../../src/components/login/RegisterForm.tsx) muestra la evaluación de la contraseña antes de enviarla.
2. La [sincronización](../../src/hooks/useInitialSessionSync.ts) obtiene la sesión inicial y el [selector](../../src/app/login/select-business/page.tsx) permite elegir empresa.
3. El [estado de autenticación](../../src/store/authSlice.ts) expone la empresa activa a las vistas; la administración de usuarios y roles consume la autorización del servidor.
