# Plan: Aislamiento de datos por empresa

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación vigente

1. [Autenticación](../../middlewares/requireAuth.ts) resuelve la identidad y el contexto desde la sesión.
2. El [middleware de autorización](../../middlewares/authorization.ts) delega a la [fachada](../../services/companyAuthorizationFacade.ts) la resolución de empresa, la pertenencia del recurso y la decisión de permiso.
3. La [conexión de tenant](../../utils/tenantConnection.ts) abre la base de datos identificada por `Company.dataDbName`, con nombre por defecto `tenant_<companyId>`.
4. El [servicio de autorización](../../services/authorizationService.ts) administra asignaciones y revisiones de la política; las [rutas de reportes](../../routes/reportRoutes.ts) declaran el permiso por operación.
