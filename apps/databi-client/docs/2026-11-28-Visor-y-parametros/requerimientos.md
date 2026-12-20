# Requerimientos: Visor de datos y parámetros

[Plan](plan.md) · [Requerimientos](requerimientos.md) · [Validación](validacion.md) · [Constitución](../../constitución.md)

## Alcance, decisiones y contexto

El visor presenta tablas de la fuente elegida para la empresa activa y permite configurar parámetros virtuales a través del Servidor. No define permisos, endpoints ni un catálogo propio de campos físicos. Trazabilidad: ERS §3.5–3.6. Para Customer e Items, consultar el [inventario del Servidor](../../../../Servidor/docs/2026-11-28-Clientes-y-articulos/requerimientos.md#inventario-vigente) y el [contrato de campos y alias de SharedTypes](../../../../DATABI-SharedTypes/docs/2026-11-28-Contratos-de-QuickBooks/requerimientos.md).

### Frontera de responsabilidad

- Este paquete gobierna componentes y comportamiento genéricos de tablas: caché, paginación, medición, fijación de columnas, acciones y parámetros virtuales.
- Las columnas disponibles, filtros permitidos y datos calculados de un reporte siguen al [catálogo de tipos](../2026-11-29-Tipos-de-reportes/requerimientos.md) y al [servidor](../../../../Servidor/docs/2026-11-28-Reportes/requerimientos.md).
- El layout específico de filtros de Reportes puede conservarse en [Reportes del cliente](../2026-11-28-Reportes/requerimientos.md), sin convertir el visor genérico en propietario de reglas de negocio.

### Consulta, estado y caché

En Listados generales se muestra la estructura con selectores inhabilitados mientras se restaura la sesión y se comprueba el acceso; el mensaje de carga aparece dentro del espacio del visor. Las consultas y los datos del visor no se montan hasta confirmar `data_viewer:read` para la empresa activa. Sin permiso, el espacio queda vacío; un error al consultar permisos se muestra en ese espacio. El permiso de lectura de reportes no da acceso al visor.

En **Listados generales**, al cargar las fuentes de la empresa activa se elige la primera disponible y su primera tabla. Una elección manual válida se conserva; al desaparecer la fuente o tabla, se elige la primera alternativa. Los selectores sin opciones permanecen inhabilitados, incluidos filtros con «Todos» sin valores reales. La tabla mostrada y la consultada usan las mismas [opciones de fuente](../../src/config/visibleSchema.ts), incluido el catálogo predeterminado por origen cuando corresponde. Una actualización de fuentes en curso no desmonta el resultado existente de la misma empresa.

- [DataViewer](../../src/components/tableViewer/DataViewer.tsx) recibe columnas, filas, carga y error; conserva la estructura de la tabla y la paginación al cambiar de estado.
- Cada consumidor consulta y mantiene la caché en la capa que conoce su contexto. Las claves incluyen todos los criterios que cambian el resultado y la autorización. Cambiar empresa, fuente, tabla o filtro descarta respuestas obsoletas; cambiar de página no repite solicitudes ya resueltas.
- El detalle adicional se consulta al abrirlo, salvo que el contrato del consumidor lo incluya en la respuesta inicial. El contenedor limita el desplazamiento de la tabla a su área.
- La caché del visor separa datos y esquema. Las claves de datos abarcan fuente, tabla y consulta; la invalidación conserva esa granularidad y evita volver a poblar la caché con respuestas tardías.
- La limpieza por antigüedad o capacidad no descarta el esquema de la tabla activa mientras se presentan sus datos. Al volver a consultar un esquema vencido se mantiene la comprobación de vigencia; cerrar sesión o cambiar de empresa sigue vaciando la caché.
- La última actualización procede de `lastSync` de la tabla en el catálogo de fuentes, no de la hora de descarga de una página. Se mantiene al paginar y filtrar, cambia con la tabla seleccionada o su sincronización y no se inventa una fecha cuando falta ese dato.
- La carga del [hook de consulta](../../src/hooks/useTableViewer.ts) depende de la consulta y el esquema seleccionados; una petición pendiente de otra tabla no oculta sus filas ni vuelve a renderizarlo. Las columnas derivadas conservan su referencia al paginar.
- Al guardar parámetros o importar sus valores desde Excel, se invalidan y recargan las filas una sola vez, sin eliminar ni volver a solicitar el esquema que no cambió.

### Parámetros virtuales

Las reglas de fórmula deben coincidir entre el [editor](../../src/lib/virtualParamEditorRules.ts), el [contrato compartido](../../../../DATABI-SharedTypes/src/logicalRule.ts) y el [compilador del Servidor](../../../../Servidor/utils/logicalRuleCompiler.ts): sintaxis, operandos, tipos de resultado y agregaciones. Se preservan las restricciones de campos y dependencias; las fórmulas no se ejecutan como JavaScript.

### Filtros y personalización

Los filtros pertenecen a cada consumidor y se presentan antes del visor. Todo filtro que cambie el resultado forma parte de la consulta y la clave de caché y reinicia la página a 1. Para conjuntos paginados, el servidor filtra antes de contar y paginar; el cliente no descarga el historial completo para filtrarlo. Si una búsqueda solo cubre la página actual, la interfaz lo indica.

Para ocultar columnas y ajustar su espacio, reutilizar [ColumnVisibilityModal](../../src/components/columnVisibility/ColumnVisibilityModal.tsx), [ColumnSizingMenu](../../src/components/tableViewer/ColumnSizingMenu.tsx) y [DataViewerProvider](../../src/components/tableViewer/DataViewerContext.tsx). Mantener al menos una columna visible, preservar el orden y significado de las columnas y permitir el desplazamiento cuando no caben.

Los visores en modales comienzan con el ajuste automático de columnas desactivado y mantienen su configuración independiente del visor de la página.

### Menús del visor

En **Más acciones**, las opciones de visor y los submenús llevan iconos adecuados. Cuando un grupo semántico supera tres opciones, agrupar las relacionadas en submenús. Los visores de datos y actividad mantienen directamente sus tres acciones de columnas.

El visor de reportes separa **Formato** de **Columnas y filas**. El primero agrupa formato de cifras y escala; el segundo reúne ajuste de columnas, totales y vista resumida cuando están disponibles. Las opciones de totales CRC y USD comparten el mismo icono de moneda. Las selecciones de formato, escala y totales muestran su indicador a la derecha.

Al seleccionar ajustes de columnas, formato, escala o totales, el menú y el foco permanecen; las acciones que abren diálogos cierran el menú. El guardado de formato y escala no bloquea visualmente las opciones y admite cambios sucesivos; su alcance, persistencia y manejo de errores se detallan en [Reportes](../2026-11-28-Reportes/requerimientos.md#formato-y-escala-del-visor).

### Ancho y acciones de fila

La última columna se llama **Acciones** y solo aparece cuando alguna fila ofrece una acción. Sus acciones se centran; la columna queda fijada a la derecha de forma predeterminada y puede fijarse o liberarse desde el menú del visor. Su encabezado permanece en la primera fila durante el desplazamiento vertical. Al fijarla, mantiene fondo opaco y un único separador izquierdo que llega desde el encabezado hasta el pie del área de tabla, incluso si hay pocas filas.

El ancho de **Acciones** tiene un mínimo de 96 px. El espacio restante se reparte entre las columnas de datos según su tipo y sus límites, sin superar el espacio disponible; el sobrante final se asigna a **Acciones**. Cada columna conserva su primera medición por tabla aunque cambien la página o los valores. Durante la carga, las filas de datos esperan a que estén disponibles sus anchos calculados. La medición y el reparto inicial del espacio se aplican antes de mostrar las filas, y los cambios de ancho no se animan; así se evita que el contenido se desplace mientras termina de calcularse el layout. Si los anchos calculados caben, la tabla no añade desplazamiento horizontal; si no caben, el desplazamiento permanece disponible.

La acción de ver detalle reutiliza el componente Button con variante ghost y el patrón accesible de las acciones existentes. Los textos, tooltips y etiquetas accesibles usan el catálogo español.
