# Plan: Modales y diálogos

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

**Plan** | [Requerimientos](requerimientos.md) | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Plan: Modales y diálogos — Cliente

### Implementación

1. [x] Definir estructura común a partir de [SearchableListModalContent](../../../apps/databi-client/src/components/appModals/SearchableListModalContent.tsx): tamaño, encabezado, contenido desplazable, foco, teclado, estados y localización.
2. [x] Aplicar el [protocolo](requerimientos.md) al detalle de [Registros de actividad](../2026-11-28-Loggers/requerimientos.md) y reutilizar sus tarjetas para los distintos tipos de recurso.
3. [x] Consumir el detalle incluido en la respuesta inicial y solicitar bajo demanda solo las páginas siguientes definidas en el [contrato compartido](../2026-11-28-Loggers/requerimientos.md).
4. [x] Aplicar el icono específico del recurso en azul y sin tooltip al `SeccionTitleGroup` del detalle; reutilizar el espaciado de `ActivityResourceLabel`.
5. [x] Compartir `ActivityChangeValue` entre cambios individuales y celdas de cargas `bulk`; mantener DataViewer también en cargas fallidas sin cambios aplicados.
6. [ ] Verificar accesibilidad y comportamiento responsive en navegador autenticado; consolidar la evidencia en [Validación](validacion.md).
7. [x] Mostrar en DataViewer todas las filas y columnas de cargas, incluso ante múltiples campos rechazados; compartir el layout de cambios entre parámetros y empresas, con valores sin negrita e icono junto al campo.
8. [x] Quitar los iconos de contexto de las filas de cargas en [Registros de actividad](<../../../apps/databi-client/src/app/(dashboard)/registros-de-actividad/page.tsx>) y etiquetar los tooltips compartidos en [ActivityChangeValue](../../../apps/databi-client/src/components/logActivity/ActivityChangeValue.tsx).
