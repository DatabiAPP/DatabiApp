# Validación: Componentes compartidos

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | [Requerimientos](requerimientos.md) | **Validación** | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Validación: Estructura actual de componentes compartidos

### Evidencia y criterios de aceptación

- **Pruebas locales:** `tests/dataTable.test.cjs` pasó y cubre tamaños de columnas, paginación y estados de carga.
- **Confirmado en navegador local:** paginación en Listados generales y estado vacío por búsqueda en Reportes de clientes. No se comparó la paridad visual contra una versión anterior ni se probaron cambios de columnas o recuperación de errores.
