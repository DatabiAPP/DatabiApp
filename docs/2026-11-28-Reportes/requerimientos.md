# Requerimientos: Reportes, filtros y pivote

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Alcance, decisiones y contexto

La disponibilidad de reportes depende de la fuente y el catálogo. La interfaz ofrece filtros, agrupaciones y comparación donde el reporte lo admite. El resultado vacío no equivale a error. Véase [API de reportes](../../../../Servidor/docs/2026-11-28-Reportes/requerimientos.md). El gráfico de ejemplo no acredita integración con el reporte; envío y gráficos son [pendientes aprobados](../../constitución.md#roadmap-de-implementación).

### Selección inicial y actualización de fuentes

- Cuando se cargan las fuentes y se confirma el permiso de lectura, se selecciona la primera disponible; al recibir su catálogo, se selecciona el primer reporte permitido en la sección y se conserva la consulta automática del visor.
- Una selección manual válida se conserva al actualizar las fuentes o el catálogo. Si la fuente o el reporte deja de existir, se usa el primero disponible; sin opciones, el selector permanece inhabilitado.
- El selector de reportes no presenta opciones del catálogo de otra fuente. Las consultas de catálogo obsoletas se cancelan y sus respuestas tardías no sustituyen la selección actual.
- Refrescar las fuentes sin cambiar su esquema no repite la consulta del catálogo ni borra la selección. No se añaden esperas artificiales ni animaciones de layout.

### Matriz de responsabilidades

Este paquete gobierna la experiencia específica de reportes en el cliente. El visor genérico y las demás capacidades no deben asumir reglas de negocio del reporte.

| Responsabilidad | Documento propietario |
| --- | --- |
| Catálogo consumido, navegación por sección y selección de reporte | Este paquete |
| Controles disponibles, filtros de tipo y comportamiento específico de cada reporte | [Tipos de reportes del cliente](../2026-11-29-Tipos-de-reportes/requerimientos.md) |
| Componentes de tabla, caché, paginación, columnas y menús comunes | [Visor de datos y parámetros](../2026-11-28-Visor-y-parametros/requerimientos.md) |
| Recetas, preferencias persistidas, impresión, descarga y archivos guardados | [Plantillas y exportación](../2026-11-28-Plantillas-y-exportacion/requerimientos.md) |
| Fórmulas, moneda, autorización y ejecución | [API y reglas del servidor](../../../../Servidor/docs/2026-11-28-Reportes/requerimientos.md) |
| Formas públicas de filtros, columnas, resultados y exportación | [DATABI-SharedTypes](../../../../DATABI-SharedTypes/src/reports.ts) |

El cliente consume las capacidades y el cálculo publicados por el servidor. Ocultar un control no sustituye su autorización ni su validación.

Para crear o modificar reportes en cualquiera de las capas, aplicar el [estándar integral de reportes](../../../../Servidor/docs/2026-11-28-Reportes/requerimientos.md#estándar-integral-para-reportes); el cliente consume el contrato y las capacidades del catálogo sin sustituir el cálculo ni la autorización del servidor.

El visor pagina las filas visibles, pero recibe el resultado completo para filtros, totales y exportaciones. La tabla completa de impresión nativa se crea al iniciar la impresión y se retira al terminar; las secciones de exportación se construyen al solicitar el archivo o la impresión del reporte.

En **Listado de artículos** se muestran inicialmente Id, código, descripción de venta, precio de venta, cantidad en inventario, activo, precio público y cantidad total. Columnas visibles ofrece los demás campos no reservados para configuración y parámetros de Items; una preferencia guardada prevalece sobre la selección inicial. El reporte conserva filtros y agrupaciones, pero no ofrece totales, pivoteo ni TOP N. El catálogo del [Servidor](../../../../Servidor/docs/2026-11-28-Reportes/requerimientos.md) declara esas capacidades y columnas.

La sección se titula **Seleccione filtros** y conserva el indicador correspondiente al orden de selección de la pantalla. Su primera fila contiene Buscar, que usa el ancho flexible disponible, seguido a la derecha por Filtros avanzados y Limpiar filtros. Los filtros de período, fechas y moneda se distribuyen en las filas siguientes. El layout se adapta al ancho disponible y los campos flexibles, incluido el último de una fila incompleta, aprovechan el espacio restante. Se conserva una separación vertical consistente entre el subtítulo, la fila de búsqueda y acciones, y los filtros secundarios; cuando estos ocupan más de una fila, sus grupos mantienen espacio suficiente para distinguirse. Sigue la disposición de Listados generales y Registros de actividad.

### Formato y escala del visor

- En **Más acciones → Formato → Formato de cifras**, elegir **Dos decimales** (predeterminado) o **Sin decimales** y activar **Negativos entre paréntesis** de forma independiente. La opción de paréntesis usa su icono correspondiente.
- En **Formato → Escala de importes**, elegir **Unidades** (U, predeterminado), **Miles** (K, divisor 1.000) o **Millones** (M, divisor 1.000.000). La escala afecta únicamente a la presentación de importes monetarios y sus totales; no altera cálculos, moneda, cantidades, porcentajes ni identificadores.
- En pantalla, las columnas monetarias escaladas indican **[K]** o **[M]** inmediatamente después del nombre, sin tooltip. La impresión, PDF y Excel incluyen una leyenda; Excel mantiene los valores originales numéricos con formato de celda y CSV conserva los datos originales. Volver a Unidades elimina la escala, pero el formato elegido puede seguir redondeando.
- Formato y escala son preferencias independientes por usuario, fuente y reporte; restablecer columnas no las modifica. Se reflejan inmediatamente sin bloquear el menú y los cambios sucesivos de cada preferencia se guardan en orden. Si falla un guardado, se notifica; si falla el último cambio, se recupera el último valor guardado. Las solicitudes de impresión y archivos conservan la configuración solicitada, aunque la preferencia cambie después. El [contrato del Servidor](../../../../Servidor/docs/2026-11-28-Reportes/requerimientos.md#formato-escala-y-preferencias) define los valores compatibles.

La organización, iconos, foco y comportamiento común de **Más acciones** se describen en [Visor de datos y parámetros](../2026-11-28-Visor-y-parametros/requerimientos.md#menús-del-visor).

Trazabilidad: ERS §3.7.

### No Ventas y Facturación-Pagos

No Ventas por cliente, No Ventas por artículo y Facturación-Pagos usan las capacidades del catálogo para ocultar totales, pivote y TOP N, manteniendo el período y los filtros existentes. Se conservan las columnas derivadas de filtros sin añadir otra implementación. Las columnas base y criterios se definen en el [Servidor](../../../../Servidor/docs/2026-11-28-Reportes/requerimientos.md#no-ventas-y-facturación-pagos); no se introduce un tipo Transacción.
