# Plan: Aislamiento de datos por empresa

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación vigente

1. [Autenticación](../../middlewares/requireAuth.ts) resuelve la identidad y el contexto desde la sesión.
2. [Autorización](../../middlewares/authorization.ts) resuelve la empresa del recurso y exige el permiso correspondiente.
3. La [conexión de tenant](../../utils/tenantConnection.ts) abre la base de datos identificada por `Company.dataDbName`, con nombre por defecto `tenant_<companyId>`.
