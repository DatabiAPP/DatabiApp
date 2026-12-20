# Plan: Modales y diálogos — Cliente

[Plan](plan.md) · [Requerimientos](requerimientos.md) · [Validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación

1. [x] Definir estructura común a partir de [SearchableListModalContent](../../src/components/appModals/SearchableListModalContent.tsx): tamaño, encabezado, contenido desplazable, foco, teclado, estados y localización.
2. [x] Aplicar el [protocolo](requerimientos.md) al detalle de [Registros de actividad](../2026-11-28-Loggers/requerimientos.md) y reutilizar sus tarjetas para los distintos tipos de recurso.
3. [x] Consumir el detalle incluido en la respuesta inicial y solicitar bajo demanda solo las páginas siguientes definidas en el [contrato compartido](../../../../DATABI-SharedTypes/docs/2026-11-29-Loggers/requerimientos.md).
4. [x] Aplicar el icono específico del recurso en azul y sin tooltip al `SeccionTitleGroup` del detalle; reutilizar el espaciado de `ActivityResourceLabel`.
5. [x] Compartir `ActivityChangeValue` entre cambios individuales y celdas de cargas `bulk`; mantener DataViewer también en cargas fallidas sin cambios aplicados.
6. [ ] Verificar accesibilidad y comportamiento responsive en navegador autenticado; consolidar la evidencia en [Validación](validacion.md).
7. [x] Mostrar en DataViewer todas las filas y columnas de cargas, incluso ante múltiples campos rechazados; compartir el layout de cambios entre parámetros y empresas, con valores sin negrita e icono junto al campo.
8. [x] Quitar los iconos de contexto de las filas de cargas en [Registros de actividad](<../../src/app/(dashboard)/registros-de-actividad/page.tsx>) y etiquetar los tooltips compartidos en [ActivityChangeValue](../../src/components/logActivity/ActivityChangeValue.tsx).
