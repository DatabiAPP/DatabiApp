# Plan: Registros de actividad — SharedTypes

[Plan](plan.md) · [Requerimientos](requerimientos.md) · [Validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación

1. [x] Definir categorías y acciones en [src/loggers.ts](../../src/loggers.ts) y [src/authorization.ts](../../src/authorization.ts), sin tipos de persistencia.
2. [x] Mantener los [DTO de lista, detalle, filtros, retención y restauración](requerimientos.md) compatibles y con los datos sensibles opcionales según permisos.
3. [x] Incorporar detalles precargados y `LogChange.outcome` por campo (`changed`/`rejected`) en el [contrato fuente](../../src/loggers.ts), conservando la forma individual existente.
4. [ ] Publicar el candidato fijado por Cliente y Servidor y validar una instalación limpia en ambos consumidores. La publicación y adopción se registran en [Validación](validacion.md).
5. [x] Compartir el vocabulario localizado de autorización para la matriz y los detalles de actividad.
6. [x] Exportar la categoría avanzada, su permiso y acciones de auditoría para los productores del Servidor y la presentación del Cliente.
7. [x] Exportar `LogViewedRow` para los campos actuales reconstruidos sin exponer la clave de la fila.
