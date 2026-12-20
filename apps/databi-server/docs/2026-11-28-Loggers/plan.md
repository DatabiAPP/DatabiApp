# Plan: Registros de actividad — Servidor

[Plan](plan.md) · [Requerimientos](requerimientos.md) · [Validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación

1. [x] Guardar eventos, detalles, política de retención y vistas previas en la colección logs de cada Compañía, según [Requerimientos](requerimientos.md#persistencia-y-transacciones).
2. [x] Conectar los productores implementados según [Inventario](requerimientos.md#productores-y-cobertura) y aplicar la garantía transaccional definida en [Requerimientos](requerimientos.md).
3. [x] Aplicar permisos, redacción y proyección de referencias en [Datos, permisos y redacción](requerimientos.md#datos-permisos-y-redacción).
4. [x] Añadir [filtros paginados y detalles autorizados](requerimientos.md#consulta-y-respuesta); agrupar cambios aplicados y rechazados de cargas Excel por una referencia interna segura de fila.
5. [x] Incorporar `log:read_advanced_activity` para consultas y exportaciones de reportes, previsualizaciones/descargas de archivos guardados y apertura explícita de detalles de filas; cifrar valores sensibles antes de persistirlos.
6. [x] Cubrir proyección autorizada, cifrado de filtros y etiquetas, exclusión de secretos y ausencia de IDs crudos de fila mediante pruebas focalizadas de [Validación](validacion.md).
7. [x] Reconstruir bajo demanda la fila consultada desde su referencia cifrada, controlar empresa, permiso y retención, y retirar la referencia cuando venza.
8. [ ] Completar las pruebas pendientes de resultados `changed`/`rejected`, fallos y reintentos; medir consultas y latencia según [Validación](validacion.md).
9. [x] Ajustar la apertura de fila para que no persista la etiqueta histórica extraída de sus datos; verificado según [Validación](validacion.md).
