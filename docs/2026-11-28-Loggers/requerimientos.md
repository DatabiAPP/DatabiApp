# Requerimientos: Registros de actividad — Cliente

[Plan](plan.md) · [Requerimientos](requerimientos.md) · [Validación](validacion.md) · [Constitución](../../constitución.md)

## Alcance y dependencias

La página **Registros de actividad** consulta solo eventos permitidos de la empresa activa. Cliente presenta los datos y aplica permisos a la interfaz; el Servidor vuelve a validar cada solicitud y decide qué nombres y detalles puede devolver. La especificación del API y la persistencia está en [Servidor](../../../../Servidor/docs/2026-11-28-Loggers/requerimientos.md); el contrato JSON está en [SharedTypes](../../../../DATABI-SharedTypes/docs/2026-11-29-Loggers/requerimientos.md).

No se migran datos de la matriz anterior. La política, sus revisiones y la caché se aíslan por empresa. Al cambiar de empresa, la interfaz descarta respuestas y selecciones de la anterior.

## Tipos, acciones y presentación

Los tipos visibles usan singular: Parámetro, Fuente de datos, Empresa, Usuario, Rol, Reporte, Plantilla, Dato y Actividad. Plantilla conserva la autorización de la categoría reports, pero se presenta con identidad propia. Las categorías disponibles dependen de los permisos efectivos del Servidor.

| Tipo | Alcance que muestra Cliente |
| --- | --- |
| Parámetro | Nombre autorizado del parámetro; tabla y fuente como contexto. |
| Fuente de datos | Cambios de fuente y resultado terminal de sincronización; Usuario indica la persona o Sistema. |
| Empresa | Cambios de empresa y negocios asociados. |
| Usuario | Cambios de cuenta y asignaciones; incluye las acciones de sesión definidas por Servidor. |
| Rol | Cambios de rol, concesiones y revisiones de la empresa seleccionada. |
| Reporte | Plantillas, exportaciones e interacciones con archivos guardados. |
| Plantilla | Identidad propia, categoría autorizada reports y fuente asociada cuando esté disponible. |
| Dato | Consulta, edición, exportación y carga; detalle de la fila solo si está autorizado. |
| Actividad | Cambios en la política de retención. Leer una lista o detalle no crea actividad. |

El listado usa DataViewer y conserva el orden de columnas **Fecha · Hora · Tipo · Acción · Usuario · Recurso · Detalles**. La columna Detalles comunica el resultado con icono, color semántico, tooltip y etiqueta accesible; los contextos de fuente, tabla y reporte no duplican texto visible. No se muestran IDs como nombres. Los nombres de campos y parámetros usan las claves estables del contrato y los alias existentes de SharedTypes; si no hay alias, se muestra el nombre original autorizado. Sin permiso de nombres, se presenta la etiqueta genérica recibida del Servidor.

## Consultas, filtros y caché

Buscar, fecha inicial/final y tipo autorizado forman parte de la consulta y la clave de caché. Los filtros se aplican antes del conteo y la paginación en el Servidor; el Cliente no descarga todas las páginas para buscar. La búsqueda cubre metadatos de resumen no sensibles, no nombres protegidos ni valores de detalle. Los límites de fecha son inclusivos y el rango inválido no inicia una consulta. Los cambios de filtro vuelven a la página 1; la búsqueda puede usar el debounce existente.

La acción se busca por sus metadatos y permanece visible en el listado; no hay selector de acción ni botón Aplicar filtros. Limpiar filtros restablece los criterios y la página. Los controles pueden ocultarse en conjunto y vuelven a abrirse desde un botón siempre disponible.

La personalización reutiliza los controles de columnas y el contexto del visor. Las siete columnas están visibles inicialmente y no se permite ocultarlas todas. Más acciones presenta directamente las opciones de columnas visibles y ajuste de espacio bajo el título Visor.

## Detalles y cargas Excel

Cuando varias columnas protegidas reciben la etiqueta genérica, el API las distingue con sufijos numéricos y mantiene la misma etiqueta como clave de encabezado y celda. El visor no vuelve a sustituir esas claves ni muestra los nombres protegidos.

El GET del listado incluye los detalles autorizados de la página. Abrir una fila no hace otra solicitud para el mismo evento. Las operaciones puntuales muestran todos sus cambios; las cargas Excel usan la forma paginada por filas y precargan la primera página. Solo las páginas posteriores se solicitan al navegar.

Los valores, referencias y trazas se presentan únicamente según las capacidades autorizadas. Para parámetros, Cliente resuelve los alias con el origen y la tabla del contexto autorizado; el ID de fuente solo se usa para consultar el origen y nunca se muestra.

Toda carga Excel mantiene el detalle masivo aunque sea correcta, parcial o fallida, tenga una sola fila o no aplique cambios. La columna «Recurso» identifica la fila afectada y cada columna dinámica conserva el nombre o alias recibido; el cliente solo resuelve un alias local cuando el valor recibido es una clave conocida y, si no, muestra ese nombre en vez de reemplazarlo por «Campo». Si el usuario no puede ver nombres protegidos, tanto el encabezado como la celda usan la etiqueta genérica localizada. Cada campo rechazado, incluidos varios campos rechazados de una misma fila, aparece en su columna con el estado localizado de no aplicado, sin valor de entrada, clave de negocio, identificador de fila ni mensaje técnico. Una edición puntual de una fila conserva todos sus cambios en un detalle no paginado.

Todos los detalles comparten la misma estructura y componentes. El encabezado localizado dice «Detalle del registro» y reutiliza en azul el icono específico del recurso que también aparece en su tarjeta; el icono de recurso no muestra tooltip. La tarjeta conserva ese icono dentro del círculo azul/rojo según el resultado. El subtítulo reutiliza `ActivityResourceLabel`: muestra primero el icono y nombre del autor, incluso cuando no hay contexto, y después fuente, tabla y reporte con separación amplia y uniforme. Para autores de sistema o sin nombre usa las etiquetas localizadas del listado, sin mostrar identificadores. `ActivityChangeValue` presenta valores anterior/nuevo y estados rechazados tanto en cambios individuales como en celdas masivas; el nombre del campo lleva a su izquierda un icono genérico reutilizado y el texto de ambos valores usa peso normal. Las actualizaciones de parámetros conservan el layout de campo y comparación que usan las actualizaciones de empresa; omiten el título redundante «Valor del parámetro». Los valores largos se truncan sin perder acceso al texto completo.

El DataViewer se monta para cualquier evento `bulk`, aunque la carga haya fallado sin registrar filas o no haya aplicado cambios. En cargas fallidas con celdas rechazadas, el evento conserva el campo y el resultado para cada fila agrupada y el visor muestra «No aplicado» bajo la columna del campo correspondiente; no muestra valores inválidos ni mensajes de error. El GET inicial precarga la primera página y el modal solo consulta páginas posteriores al navegar.

La estructura visual, accesibilidad y dimensiones del modal se definen en el [protocolo compartido](../2026-12-01-Modales-y-dialogos/requerimientos.md).

La presentación de valores de cambios usa una resolución común por tipo de recurso y clave estable del campo. Si el campo corresponde a opciones de un selector existente, se reutiliza el catálogo localizado que consume ese selector y se admiten tanto claves enum como valores numéricos del enum. Para campos de tablas, se reutilizan los alias de valores de fuente y tabla definidos en SharedTypes. Los booleanos usan las etiquetas del visor de datos. Los valores libres o sin opción registrada conservan su representación original; la localización no solicita datos adicionales al abrir un registro. En detalles no paginados, los subtítulos visibles «Valor anterior» y «Valor nuevo» no se repiten en tooltips; las celdas del visor pueden conservarlos porque sus valores no incluyen esas etiquetas.

Los cambios de matriz con concesiones `rol:recurso:acción` se agrupan por recurso, con el mismo icono de lápiz de los demás campos. Cada permiso muestra la acción localizada y el rol afectado, precedidos por un icono de otorgado o revocado con etiqueta accesible y tooltip; no se repiten subtítulos de permisos agregados y retirados. La lista usa texto de tamaño pequeño, interlineado amplio y separación entre elementos. Los recursos y acciones usan el mismo catálogo compartido que la matriz; los roles iniciales tienen etiquetas compartidas y las claves de rol desconocidas se conservan. Los valores malformados o con recursos o acciones desconocidos mantienen su representación original como cambios individuales.

## Localización y navegación

En cambios de matriz, los roles afectados aparecen una sola vez en el subtítulo, inmediatamente después del autor, con su icono y tooltip de rol. La lista muestra solo la acción de cada permiso, sin repetir el rol; cuando hay varios roles afectados, cada acción conserva el rol asociado en su título emergente.

Textos, errores, tooltips, nombres accesibles y encabezados usan el catálogo español con getLocaleTexts() o props traducidas. La navegación y las migas de pan usan «Registros de actividad» y «Retención de registros de actividad». No se agregan rutas de compatibilidad.
