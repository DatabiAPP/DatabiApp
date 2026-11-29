# Requerimientos: Aislamiento de datos por empresa

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Alcance, decisiones y contexto

Una sesión no otorga acceso a todas las empresas: la asignación y los permisos se verifican por empresa. Los datos del tenant se resuelven por su base de datos, no por una base fija en el cliente. La limpieza o migración de datos históricos no se considera validada por el diseño actual. Véase [empresa activa](../../../Cliente/databi-app/docs/2026-11-28-Acceso-y-empresas/requerimientos.md).

Trazabilidad: ERS §3.2–3.3 y §3.10.
