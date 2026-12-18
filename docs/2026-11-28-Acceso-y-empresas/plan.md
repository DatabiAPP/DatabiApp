# Plan: Acceso y empresa activa

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación vigente

1. El [formulario](../../src/components/login/LoginForm.tsx) ofrece ingreso, registro y recuperación; el [registro](../../src/components/login/RegisterForm.tsx) muestra la evaluación de la contraseña antes de enviarla.
2. La [sincronización](../../src/hooks/useInitialSessionSync.ts) obtiene la sesión inicial y el [selector](../../src/app/login/select-business/page.tsx) permite elegir empresa.
3. El [estado de autenticación](../../src/store/authSlice.ts) expone la empresa activa a las vistas; la administración de usuarios y roles consume la autorización del servidor.

## Implementación en curso: configuración avanzada

1. [ ] Mantener la moneda base en la configuración de empresa y resolver la moneda local por fuente en el servidor; usar CRC si no hay declaración ni dato verificable, preservando valores existentes.
2. [ ] Integrar Parámetros obligatorios dentro de Configuración avanzada, conservando su permiso, estado y guardado independiente.
3. [ ] Representar el origen con un select, **Multimoneda** con el énfasis acordado y explicaciones de moneda base/vínculos dirigidos en tooltips.
4. [ ] Aplicar estados de permiso, tenant, revisión optimista, rechazo de ediciones obsoletas, aviso de diferencias y confirmación explícita según el [plan transversal](../../../../Servidor/docs/2026-12-17-Configuracion-avanzada-empresa/plan.md); no confiar la autorización a la interfaz ni simular detección o atomicidad.
5. [ ] Validar cambio de empresa, conservación de datos y declaraciones, errores y estados accesibles; ejecutar también los criterios existentes de este paquete y de las jurisdicciones afectadas.
6. [ ] Reutilizar la acción responsive de la cabecera y ordenar opciones de moneda con navegación accesible, verificando escritorio y móvil.
