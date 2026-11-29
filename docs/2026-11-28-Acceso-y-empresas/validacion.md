# Validación: Acceso y empresa activa

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Evidencia y criterios de aceptación

- **Confirmado en navegador (28 de noviembre de 2026, Costa Rica; dominio oficial):** aparecen ingreso por contraseña, opción Google y registro; se abrió el registro y la recuperación y se volvió al ingreso. `/login/select-business`, `/visor-datos` y `/reportes` redirigieron a `/login` sin sesión. No se enviaron formularios ni correos.
- **Pruebas locales:** los casos de localización, usuarios y permisos de `tests/authLocale.test.cjs` y `tests/createCompanyUser.test.cjs` pasaron.
- **Confirmado en navegador local (`localhost:3000`, sesión compartida):** el selector cambió entre dos empresas autorizadas. Al pasar de una empresa con datos a otra sin fuentes visibles en el visor, se restableció el selector de fuente y la tabla anterior desapareció.
- **No ejecutado:** ingreso completo controlado, restauración de la empresa al recargar y cambio durante una petición aún en curso.
- **Política de contraseñas:** `node --test tests/*.test.cjs` pasó (97/97) en Windows, Node.js 22, con SharedTypes local recompilado. [Localización de reglas](../../tests/authLocale.test.cjs) y [formulario de Cuenta](../../tests/createCompanyUser.test.cjs) cubren los mensajes y el rechazo de contraseñas débiles; no se modificaron credenciales reales.
