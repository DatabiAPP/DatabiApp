# Plan: Aislamiento de datos por empresa

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación vigente

1. [Autenticación](../../middlewares/requireAuth.ts) resuelve la identidad y el contexto desde la sesión.
2. El [middleware de autorización](../../middlewares/authorization.ts) delega a la [fachada](../../services/companyAuthorizationFacade.ts) la resolución de empresa, la pertenencia del recurso y la decisión de permiso.
3. La [conexión de tenant](../../utils/tenantConnection.ts) abre la base de datos identificada por `Company.dataDbName`, con nombre por defecto `tenant_<companyId>`.
4. El [servicio de autorización](../../services/authorizationService.ts) administra asignaciones y revisiones de la política; las [rutas de reportes](../../routes/reportRoutes.ts) declaran el permiso por operación.

## Injerencia aprobada, pendiente de validación

1. [ ] Verificar edición de moneda local con `data_source:update` resolviendo tenant y propietario desde la fuente persistida, sin confiar en el tenant del cliente ni requerir `company_settings:update`.
2. [ ] Rechazar fuente ajena y tenant incorrecto; probar permisos ausentes/revocados y revisión obsoleta. Validar junto con [fuentes](../2026-11-28-Observabilidad-de-sincronizacion/plan.md) y [Configuración avanzada](../2026-12-17-Configuracion-avanzada-empresa/plan.md).
