# Requerimientos: Acceso y empresa activa

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Alcance, decisiones y contexto

La cuenta personal no concede acceso a una empresa. La interfaz mantiene un contexto activo para consultar datos y habilitar acciones; la autorización efectiva corresponde al [servidor](../../../../Servidor/docs/2026-11-28-Aislamiento-multiempresa/requerimientos.md). La política y el correo de cuenta se describen en [Autenticación y correo](../../../../Servidor/docs/2026-11-28-Autenticacion-y-correo/requerimientos.md).

Trazabilidad: ERS §3.1–3.4 y §3.10.

### Contraseñas

- El formulario de registro indica la fortaleza y las reglas incumplidas mediante `checkPassword` del paquete compartido. El servidor aplica la política; el cliente no es una frontera de seguridad.
- Las contraseñas nuevas tienen un mínimo de 12 caracteres y máximo de 72 bytes UTF-8. Las frases de 16 o más caracteres quedan exentas del requisito de clases de caracteres, no del resto de las [reglas compartidas](../../../../DATABI-SharedTypes/src/passwordPolicy.ts).
- Un inicio de sesión no vuelve a evaluar el cumplimiento de la contraseña existente. El cambio autenticado desde [Cuenta](<../../src/app/(dashboard)/cuenta/page.tsx>) y la recuperación aplican la política a la contraseña nueva.
