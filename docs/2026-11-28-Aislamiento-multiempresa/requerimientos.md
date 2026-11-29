# Requerimientos: Aislamiento de datos por empresa

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Alcance, decisiones y contexto

Una sesión no otorga acceso a todas las empresas: la asignación y los permisos se verifican por empresa. Los datos del tenant se resuelven por su base de datos, no por una base fija en el cliente. La limpieza o migración de datos históricos no se considera validada por el diseño actual. Véase [empresa activa](../../../Cliente/databi-app/docs/2026-11-28-Acceso-y-empresas/requerimientos.md).

Trazabilidad: ERS §3.2–3.3 y §3.10.

### Autorización y fachada RBAC

- `Company` es el tenant. Los [modelos de autorización](../../models/authorizationModels.ts) mantienen una asignación por par usuario/empresa y revisiones de la matriz. Sin asignación, concesión o política disponible se deniega el acceso. Los privilegios de plataforma son independientes de los roles de empresa.
- La [fachada](../../services/companyAuthorizationFacade.ts) verifica los recursos de la empresa objetivo antes de dar acceso. El permiso se asigna a una operación, no al verbo HTTP: el catálogo de reportes requiere `report:read`, la ejecución y los años comparables `report:run`, y la exportación `report:export`. Plantillas y archivos usan permisos propios.
- Una revisión de concesiones para acciones existentes se aplica en ejecución. Incorporar una acción nueva requiere declararla en el [contrato compartido](../../../DATABI-SharedTypes/src/authorization.ts), vincularla a la ruta y comprobarla con pruebas. La matriz activa no se duplica como una tabla fija en la documentación ni en el Cliente.
- El Cliente consulta permisos efectivos para su empresa activa. La interfaz no reemplaza la decisión del Servidor. Esta versión no implementa permisos por creador, por proyecto o por cada fuente como política independiente.
