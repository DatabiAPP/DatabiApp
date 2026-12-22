# Plan: Acceso, autenticación y empresas

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

**Plan** | [Requerimientos](requerimientos.md) | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Plan: Acceso y empresa activa

### Implementación vigente

1. El [formulario](../../../apps/databi-client/src/components/login/LoginForm.tsx) ofrece ingreso, registro y recuperación; el [registro](../../../apps/databi-client/src/components/login/RegisterForm.tsx) muestra la evaluación de la contraseña antes de enviarla.
2. La [sincronización](../../../apps/databi-client/src/hooks/useInitialSessionSync.ts) obtiene la sesión inicial y el [selector](../../../apps/databi-client/src/app/login/select-business/page.tsx) permite elegir empresa.
3. El [estado de autenticación](../../../apps/databi-client/src/store/authSlice.ts) expone la empresa activa a las vistas; la administración de usuarios y roles consume la autorización del servidor.

### Implementación en curso: configuración avanzada

1. [ ] Mantener la moneda base en la configuración de empresa y resolver la moneda local por fuente en el servidor; usar CRC si no hay declaración ni dato verificable, preservando valores existentes.
2. [ ] Integrar Parámetros obligatorios dentro de Configuración avanzada, conservando su permiso, estado y guardado independiente.
3. [ ] Representar el origen con un select, **Multimoneda** con el énfasis acordado y explicaciones de moneda base/vínculos dirigidos en tooltips.
4. [ ] Aplicar estados de permiso, tenant, revisión optimista, rechazo de ediciones obsoletas, aviso de diferencias y confirmación explícita según el [plan transversal](../2026-12-17-Configuracion-avanzada-empresa/plan.md); no confiar la autorización a la interfaz ni simular detección o atomicidad.
5. [ ] Validar cambio de empresa, conservación de datos y declaraciones, errores y estados accesibles; ejecutar también los criterios existentes de este paquete y de las jurisdicciones afectadas.
6. [ ] Reutilizar la acción responsive de la cabecera y ordenar opciones de moneda con navegación accesible, verificando escritorio y móvil.

## Backend (BE) — Plan: Aislamiento de datos por empresa

### Implementación vigente

1. [Autenticación](../../../apps/databi-server/middlewares/requireAuth.ts) resuelve la identidad y el contexto desde la sesión.
2. El [middleware de autorización](../../../apps/databi-server/middlewares/authorization.ts) delega a la [fachada](../../../apps/databi-server/services/companyAuthorizationFacade.ts) la resolución de empresa, la pertenencia del recurso y la decisión de permiso.
3. La [conexión de tenant](../../../apps/databi-server/utils/tenantConnection.ts) abre la base de datos identificada por `Company.dataDbName`, con nombre por defecto `tenant_<companyId>`.
4. El [servicio de autorización](../../../apps/databi-server/services/authorizationService.ts) administra asignaciones y revisiones de la política; las [rutas de reportes](../../../apps/databi-server/routes/reportRoutes.ts) declaran el permiso por operación.

### Injerencia aprobada, pendiente de validación

1. [ ] Verificar edición de moneda local con `data_source:update` resolviendo tenant y propietario desde la fuente persistida, sin confiar en el tenant del cliente ni requerir `company_settings:update`.
2. [ ] Rechazar fuente ajena y tenant incorrecto; probar permisos ausentes/revocados y revisión obsoleta. Validar junto con [fuentes](../2026-11-28-Observabilidad-de-sincronizacion/plan.md) y [Configuración avanzada](../2026-12-17-Configuracion-avanzada-empresa/plan.md).

## Backend (BE) — Plan: Autenticación y correo de cuenta

### Implementación vigente

1. Las [rutas de autenticación](../../../apps/databi-server/routes/authRoutes.ts) exponen ingreso local, Google, sesión y cierre de sesión.
2. [Verificación](../../../apps/databi-server/services/emailVerificationService.ts) gestiona la comprobación de correo; las rutas también aceptan invitaciones.
3. [Recuperación](../../../apps/databi-server/services/passwordResetService.ts) emite y consume tokens de restablecimiento; el [mailer](../../../apps/databi-server/utils/mailer.ts) entrega los mensajes de cuenta cuando está configurado.
4. [Configuración del transporte](../../../apps/databi-server/utils/mailer.ts): Resend utiliza `RESEND_API_KEY` y `EMAIL_FROM`; `EMAIL_PROVIDER=gmail-smtp` utiliza `GMAIL_USER` y `GMAIL_APP_PASSWORD`. Los secretos pertenecen al ambiente de ejecución; los enlaces usan el frontend configurado.
