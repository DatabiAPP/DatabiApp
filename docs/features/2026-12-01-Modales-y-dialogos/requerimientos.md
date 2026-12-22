# Requerimientos: Modales y diálogos

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | **Requerimientos** | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Requerimientos: Modales y diálogos — Cliente

### Alcance y decisiones

Este documento define el protocolo de los modales nuevos o modificados. Los referentes son el modal de parámetros por tabla ([ParameterConfigurationModal](../../../apps/databi-client/src/components/parameters/ParameterConfigurationModal.tsx), [SearchableListModalContent](../../../apps/databi-client/src/components/appModals/SearchableListModalContent.tsx)) y el detalle de Registros de actividad, cuyo contenido específico está en sus [requerimientos](../2026-11-28-Loggers/requerimientos.md).

#### Estructura

- Reutilizar el contenedor estándar: 95vw de ancho, máximo 4xl y hasta 90vh de alto. El encabezado y las acciones permanecen fuera del área desplazable; el cuerpo ocupa el espacio disponible.
- Usar Dialog, DialogTitle y DialogDescription del sistema existente. El título es accesible y describe el contenido; el subtítulo se reserva para contexto útil.
- En cuerpos anchos, los elementos flexibles pueden encogerse y los valores largos no deben desbordar el modal. El texto completo sigue disponible mediante tooltip o un mecanismo accesible equivalente.
- Cuando se comparan valores, mostrar los estados anterior y nuevo en la misma fila y adaptar su disposición a pantallas estrechas. El nombre del campo lleva a su izquierda el icono genérico de cambio reutilizado; los valores anterior y nuevo usan peso normal, sin negrita.
- Las actualizaciones de parámetros usan la misma estructura de campo y comparación que las actualizaciones de empresa. El título identifica el campo cambiado y omite «Valor del parámetro», porque ese contexto ya está implícito.

#### Accesibilidad y comportamiento

Conservar la gestión de foco, foco visible, teclado y cierre esperado con Escape y clic exterior. Mostrar los estados de carga, error y vacío que correspondan. Los controles del pie permanecen visibles cuando el modal contiene una zona desplazable.

Todos los textos, tooltips y nombres accesibles usan el catálogo español y getLocaleTexts() o props traducidas. Reutilizar componentes existentes cuando coincida su responsabilidad; extraer una pieza compartida solo cuando haya consumidores concretos. Los detalles informativos que deben permanecer abiertos no presentan affordances de colapso.

#### Aplicación en Registros de actividad

El modal sigue el tamaño y la estructura anteriores. Su encabezado reutiliza `SeccionTitleGroup`, muestra el título localizado «Detalle del registro» y usa en azul el icono específico del recurso, sin tooltip en el encabezado ni en el icono de recurso de la tarjeta. El subtítulo muestra solo el contexto autorizado y usa el espaciado compartido de `ActivityResourceLabel`. El cuerpo usa una tarjeta estable por evento, compartida entre tipos de recurso; cambios de creación, actualización y eliminación conservan la presentación definida en los [requerimientos de Registros de actividad](../2026-11-28-Loggers/requerimientos.md). `ActivityChangeValue` reutiliza la presentación truncada de valores y el estado localizado de campos rechazados en cambios individuales y en el visor masivo. Los lados sin valor o vacíos se representan con «-», como en los listados generales. Los tooltips de valores presentes reutilizan el componente común y muestran solo «Valor antiguo» o «Nuevo valor», sin repetir el valor ni añadir puntuación.

El listado precarga los detalles autorizados de la página. Abrir una fila no vuelve a solicitar el evento; solo las páginas siguientes de cargas masivas se consultan al navegar. Todo detalle de carga Excel usa DataViewer paginado, con una o varias filas, con éxito o error, y aunque no haya cambios aplicados. En las filas de ese visor, «Recurso» identifica la fila afectada y no se repiten los iconos de fuente, tabla o reporte del contexto externo. Cada campo/parámetro usa su nombre o alias disponible como encabezado dinámico. Si el cliente no reconoce una clave para localizar, conserva el encabezado recibido; los nombres protegidos sin permiso usan la misma etiqueta genérica en encabezado y fila. Cada campo rechazado, incluso varios campos de una misma fila, aparece bajo su columna como «No aplicado» y sin valores del archivo. La tarjeta y la tabla usan la altura disponible para mantener la paginación al pie del modal.
