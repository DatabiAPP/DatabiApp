# Requerimientos: Reportes

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | **Requerimientos** | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Requerimientos: Reportes, filtros y pivote

### Alcance, decisiones y contexto

La disponibilidad de reportes depende de la fuente y el catálogo. La interfaz ofrece filtros, agrupaciones y comparación donde el reporte lo admite. El resultado vacío no equivale a error. Véase API de reportes. El gráfico de ejemplo no acredita integración con el reporte; envío y gráficos son [pendientes aprobados](../../../apps/databi-client/constitución.md#roadmap-de-implementación).

#### Selección inicial y actualización de fuentes

- Cuando se cargan las fuentes y se confirma el permiso de lectura, se selecciona la primera disponible; al recibir su catálogo, se selecciona el primer reporte permitido en la sección y se conserva la consulta automática del visor.
- Una selección manual válida se conserva al actualizar las fuentes o el catálogo. Si la fuente o el reporte deja de existir, se usa el primero disponible; sin opciones, el selector permanece inhabilitado.
- El selector de reportes no presenta opciones del catálogo de otra fuente. Las consultas de catálogo obsoletas se cancelan y sus respuestas tardías no sustituyen la selección actual.
- Refrescar las fuentes sin cambiar su esquema no repite la consulta del catálogo ni borra la selección. **Revalidación silenciosa en segundo plano:** el sondeo periódico de `AppDataSync` (cada 30 s) y el evento `visibilitychange` (regreso a la pestaña) **nunca** deben activar `dataSourcesLoading` ni volver a skeletonizar `ReportSelector`, el título de `ReportControls` ni `ReportResults` cuando `dataSourcesState.loadedCompanyId === companyId` (una revalidación con `activeRequestId !== null` para la misma empresa ya cargada no es una carga bloqueante). No se añaden esperas artificiales ni animaciones de layout.
- **Carga continua sin falsos estados vacíos (estándar de Registros de actividad):** al navegar a `/reportes/clientes` o `/reportes/articulos` (o al recargar), la interfaz **nunca** debe parpadear `"No hay fuentes con la tabla requerida"` ni `"Seleccione una base de datos y reporte para continuar"` mientras cargan permisos (`permissionsStatus !== 'ready'`), fuentes (`dataSourcesLoading` o fuentes de la empresa aún no sincronizadas), la autoselección de fuente, el catálogo (`reportsLoading` / `catalogSourceId !== selectedSourceId`) o la autoselección del primer reporte permitido. Durante toda esa cadena inicial, `ReportResults` debe permanecer en un único estado continuo de carga (`loading = true`, `<Spinner className="size-8" />` + texto localizado) dentro del marco estático de `Card` + controles deshabilitados, transitando directamente a resultados con `.databi-reveal`. El mensaje `"No hay fuentes..."` o `"Seleccione..."` solo puede mostrarse cuando todas las consultas previas terminaron y realmente no hay fuentes ni reportes elegibles.

#### Homogeneización visual, controles shadcn y localización en Reportes

- **Alineación exacta en barra de filtros (`0px` de desfase):** corregir el desfase vertical de `4px` de `Moneda` respecto a `Periodo de tiempo`, `Fecha inicial` y `Fecha final` en [ReportViewer](../../../apps/databi-client/src/components/reports/ReportViewer.tsx) (eliminando `space-y-1` sobre contenedores que incluyen un `<input className="sr-only">` o migrando a `flex flex-col gap-1.5` + `DatePicker` compartido sin input oculto en flujo).
- **Componentes shadcn adaptados a DATABI:** unificar `Fecha inicial` y `Fecha final` con el componente compartido `DatePicker` (`Popover` + `Calendar`, `h-9`, mismo que Listados generales y Registros de actividad); migrar los botones de cambio de vista en comparación (`Tabla` / `Totales`) a `<ToggleGroup>` de shadcn; usar `<Alert>` en avisos de permiso/validación; y en `/reportes` hub acompañar tarjetas deshabilitadas (`Proveedores - Compras`) con una insignia `<Badge variant="secondary">` clara (p. ej. «Próximamente») en lugar de un botón azul lavado sin contexto.
- **Localización y ortografía sin regresiones:** añadir `articulos` → **`Artículos`** y `clientes` → **`Clientes`** en [DynamicBreadcrumb](../../../apps/databi-client/src/components/dynamicBreadcrumb.tsx), parametrizar el `aria-label` de paginación por sección (evitando `"Paginación del reporte de clientes"` en `/reportes/articulos`), corregir `"Código articulo"` → **`"Código artículo"`** y traducir los valores de tipo de artículo (`service` → `Servicio`, `inventory` → `Inventario`, etc.) en el listado de artículos, y corregir la errata `"Agrupa filas según de un campo y suma el resto"` → **`"Agrupa filas según un campo y suma el resto"`** en el modal de filtros avanzados.

#### Matriz de responsabilidades

Este paquete gobierna la experiencia específica de reportes en el cliente. El visor genérico y las demás capacidades no deben asumir reglas de negocio del reporte.

| Responsabilidad | Documento propietario |
| --- | --- |
| Catálogo consumido, navegación por sección y selección de reporte | Este paquete |
| Controles disponibles, filtros de tipo y comportamiento específico de cada reporte | [Tipos de reportes del cliente](../2026-11-29-Tipos-de-reportes/requerimientos.md) |
| Componentes de tabla, caché, paginación, columnas y menús comunes | [Visor de datos y parámetros](../2026-11-29-Parametros-obligatorios-por-empresa/requerimientos.md) |
| Recetas, preferencias persistidas, impresión, descarga y archivos guardados | [Plantillas y exportación](../2026-11-28-Plantillas-y-archivos/requerimientos.md) |
| Fórmulas, moneda, autorización y ejecución | API y reglas del servidor |
| Formas públicas de filtros, columnas, resultados y exportación | [DATABI-SharedTypes](../../../packages/sharedtypes/src/reports.ts) |

El cliente consume las capacidades y el cálculo publicados por el servidor. Ocultar un control no sustituye su autorización ni su validación.

Para crear o modificar reportes en cualquiera de las capas, aplicar el [estándar integral de reportes](requerimientos.md#estándar-integral-para-reportes); el cliente consume el contrato y las capacidades del catálogo sin sustituir el cálculo ni la autorización del servidor.

El visor pagina las filas visibles, pero recibe el resultado completo para filtros, totales y exportaciones. La tabla completa de impresión nativa se crea al iniciar la impresión y se retira al terminar; las secciones de exportación se construyen al solicitar el archivo o la impresión del reporte.

En **Listado de artículos** se muestran inicialmente Id, código, descripción de venta, precio de venta, cantidad en inventario, activo, precio público y cantidad total. Columnas visibles ofrece los demás campos no reservados para configuración y parámetros de Items; una preferencia guardada prevalece sobre la selección inicial. El reporte conserva filtros y agrupaciones, pero no ofrece totales, pivoteo ni TOP N. El catálogo del Servidor declara esas capacidades y columnas.

La sección se titula **Seleccione filtros** y conserva el indicador correspondiente al orden de selección de la pantalla. Su primera fila contiene Buscar, que usa el ancho flexible disponible, seguido a la derecha por Filtros avanzados y Limpiar filtros. Los filtros de período, fechas y moneda se distribuyen en las filas siguientes. El layout se adapta al ancho disponible y los campos flexibles, incluido el último de una fila incompleta, aprovechan el espacio restante. Se conserva una separación vertical consistente entre el subtítulo, la fila de búsqueda y acciones, y los filtros secundarios; cuando estos ocupan más de una fila, sus grupos mantienen espacio suficiente para distinguirse. Sigue la disposición de Listados generales y Registros de actividad.

#### Formato y escala del visor

- En **Más acciones → Formato → Formato de cifras**, elegir **Dos decimales** (predeterminado) o **Sin decimales** y activar **Negativos entre paréntesis** de forma independiente. La opción de paréntesis usa su icono correspondiente.
- En **Formato → Escala de importes**, elegir **Unidades** (U, predeterminado), **Miles** (K, divisor 1.000) o **Millones** (M, divisor 1.000.000). La escala afecta únicamente a la presentación de importes monetarios y sus totales; no altera cálculos, moneda, cantidades, porcentajes ni identificadores.
- En pantalla, las columnas monetarias escaladas indican **[K]** o **[M]** inmediatamente después del nombre, sin tooltip. La impresión, PDF y Excel incluyen una leyenda; Excel mantiene los valores originales numéricos con formato de celda y CSV conserva los datos originales. Volver a Unidades elimina la escala, pero el formato elegido puede seguir redondeando.
- Formato y escala son preferencias independientes por usuario, fuente y reporte; restablecer columnas no las modifica. Se reflejan inmediatamente sin bloquear el menú y los cambios sucesivos de cada preferencia se guardan en orden. Si falla un guardado, se notifica; si falla el último cambio, se recupera el último valor guardado. Las solicitudes de impresión y archivos conservan la configuración solicitada, aunque la preferencia cambie después. El [contrato del Servidor](requerimientos.md#formato-escala-y-preferencias) define los valores compatibles.

La organización, iconos, foco y comportamiento común de **Más acciones** se describen en [Visor de datos y parámetros](../2026-11-29-Parametros-obligatorios-por-empresa/requerimientos.md#menús-del-visor). En reportes, **`Imprimir`** vive dentro del submenú **`Exportar`** y **`Vista jerárquica`** se ofrece como submenú de niveles (`CustomerTreeSubmenu`, `DropdownMenuRadioGroup`) sin abrir modal.

Trazabilidad: ERS §3.7.

#### No Ventas y Facturación-Pagos

No Ventas por cliente, No Ventas por artículo y Facturación-Pagos usan las capacidades del catálogo para ocultar totales, pivote y TOP N, manteniendo el período y los filtros existentes. Se conservan las columnas derivadas de filtros sin añadir otra implementación. Las columnas base y criterios se definen en el [Servidor](requerimientos.md#no-ventas-y-facturación-pagos); no se introduce un tipo Transacción.

## Backend (BE) — Requerimientos: API y reglas de reportes

### Alcance, decisiones y contexto

El cliente usa la clave de reporte y el contexto de la fuente, no los pipelines ni las colecciones internas. La fuente y el permiso se validan antes de ejecutar. Las reglas, campos y formatos vigentes están en el proveedor y sus estrategias: no se conservan ejemplos históricos como contrato. Véase reportes del cliente y [consolidación monetaria](../2026-11-28-Consolidacion-monetaria/requerimientos.md). Envío y gráficos integrados son [pendientes aprobados](../../../apps/databi-server/constitución.md#roadmap-de-implementación).

#### Matriz de responsabilidades

Esta capacidad es el punto de integración del servidor, no el propietario de todas las reglas de reportes.

| Responsabilidad | Documento propietario |
| --- | --- |
| Resolución de fuentes, autorización, rutas, registro de estrategias y ejecución | Este paquete |
| Clasificación, secciones, columnas, capacidades y reglas de negocio de cada tipo | [Tipos de reportes](../2026-11-29-Tipos-de-reportes/requerimientos.md) |
| Conversión, agregación y representación de datos en moneda base | [Consolidación monetaria](../2026-11-28-Consolidacion-monetaria/requerimientos.md) |
| Recetas reutilizables, preferencias persistidas y ciclo de archivos/exportaciones | [Plantillas y archivos](../2026-11-28-Plantillas-y-archivos/requerimientos.md) |
| Navegación, filtros, controles, estados y presentación interactiva | Reportes del cliente |
| Contratos públicos, tipos de filtros, columnas y resultados compartidos | [DATABI-SharedTypes](../../../packages/sharedtypes/src/reports.ts) |

Los proveedores pueden implementar las decisiones propietarias de otra capacidad, pero no deben moverlas a otro documento ni duplicarlas como contrato independiente.

#### Estándar integral para reportes

Este spec orienta la creación y modificación de reportes. Describe contratos y mecanismos existentes y fija criterios para nuevos cambios; no certifica que todos los reportes históricos los cumplan ni agrega capacidades de producto. Las excepciones de cada tipo y sus decisiones de negocio se especifican en [tipos de reportes](../2026-11-29-Tipos-de-reportes/requerimientos.md).

1. **Definir el significado antes de implementar.** Para cada reporte documentar sección y tipo cuando estén definidos, población, fuente y tablas requeridas u opcionales, grano de cada fila, período y campo de fecha de cada operación, fórmula, moneda, agrupación, filtros, columnas y controles permitidos. Precisar qué sucede con datos ausentes, cero, conversiones imposibles y filas sin operación. No confundir pagos realizados en un período con pagos de facturas emitidas en ese período.
2. **Contratos y registro.** Usar los tipos públicos de [SharedTypes](../../../packages/sharedtypes/src/reports.ts), la interfaz [ReportStrategy y ReportProvider](../../../apps/databi-server/reports/reportTypes.ts), y el [registro por origen](../../../apps/databi-server/reports/reportRegistry.ts). La definición declara clave, endpoint, columnas, filtros, tablas y capacidades aplicables; los textos visibles se localizan en los catálogos existentes. El proveedor solo publica un reporte cuando sus requisitos de tablas se satisfacen en el ámbito de fuentes que la estrategia realmente consulta. `parameterTables` describe parámetros ofrecidos al usuario; las tablas adicionales necesarias para enriquecer fórmulas no deben ampliar esos filtros.
3. **Seguridad y flujo.** Las [rutas](../../../apps/databi-server/routes/reportRoutes.ts) validan solicitudes y permisos; el [servicio](../../../apps/databi-server/services/reportService.ts) resuelve la fuente autorizada, su empresa y conexión tenant antes de ejecutar la estrategia y aplicar la consulta común. La interfaz nunca sustituye esa autorización. Reportes de origen no soportado o claves inexistentes deben fallar explícitamente, no usar otro proveedor como fallback.
4. **Reglas y agregación.** Cargar defaults y overrides por fuente y tabla mediante [loadReportLogicalRules](../../../apps/databi-server/reports/reportModelUtils.ts) y compilar campos con [compileCalculatedField](../../../apps/databi-server/utils/logicalRuleCompiler.ts), sin reconstruir sus fórmulas en cada reporte. Para medidas compuestas, definir la expresión de negocio una sola vez y reutilizar el Composite y sus operandos para cálculo y descripción; no acoplar conceptos distintos solo porque hoy coincidan sus operaciones. El cálculo por moneda existente usa `queryIndicatorTotals`; Facturación-Pagos usa los términos aditivos del mismo Composite después de agrupar por cliente. Los términos no aditivos se rechazan en esa descomposición.
5. **Moneda y períodos.** En QuickBooks, valorar cada documento (o línea de detalle mediante su encabezado en la misma fuente y tenant) antes de sumar o aplicar signos usando los [helpers del origen](../../../apps/databi-server/reports/origins/quickbooksDesktop/homeCurrency.ts) y conservar los [metadatos de moneda local](../../../apps/databi-server/reports/homeCurrency.ts). Según [Consolidación monetaria](../2026-11-28-Consolidacion-monetaria/requerimientos.md), en multimoneda la valoración aplica con `consolidatedCustomer` activo o inactivo y soporta cualquier `baseCurrency` cuando `sourceHomeCurrency === baseCurrency` y `!currencyWasLinked` (no limitada a `CRC`); en `SalesReceipt`, el total prioriza `TotalAmountInHomeCurrency` con respaldo en `ExchangeRate`, y las líneas de detalle y componentes usan `ExchangeRate` del encabezado (sin tasas implícitas). Distinguir cero conocido de importe incompleto y propagar los motivos (`missing-data`, `invalid-data`, `unsupported`): no presentar un parcial como total completo. El período público usa `DD-MM-YYYY`; donde se aplique rango por día completo, validar el calendario y consultar desde el inicio inclusivo hasta el día siguiente exclusivo.
6. **Cliente y exportación.** El [servicio del cliente](../../../apps/databi-client/src/api/reportServices.ts) consume el catálogo y el endpoint compartido; el [visor](../../../apps/databi-client/src/components/reports/ReportViewer.tsx) reutiliza capacidades, filtros y formato existentes. Estados de carga, vacío y error son distintos. Cuando el reporte admite exportación, preservar significado, selección y datos numéricos; la escala de presentación no modifica cálculos. Las plantillas son configuraciones, no archivos generados.
7. **Aceptación por cambio.** Agregar pruebas focalizadas del cálculo y sus límites, configuración y overrides, ámbito de fuente/empresa, contrato de catálogo y consumidores afectados; comprobar errores y datos parciales. Si se altera una capacidad visible, contrastar pantalla y exportación en navegador autenticado cuando esté disponible. Registrar comandos, evidencia y límites en [validación](validacion.md); una lectura de código o prueba simulada no acredita datos de una fuente real.

Como referencia, [Facturación-Pagos](../../../apps/databi-server/reports/strategies/billingPaymentsByCustomerReportStrategy.ts) aplica este flujo con un Composite aditivo, pagos independientes, consolidación de clientes y valoración previa en CRC; los demás reportes conservan sus propias reglas de negocio.

#### Formato, escala y preferencias

Las preferencias de vista se guardan por usuario, fuente y clave de reporte. `numberFormat` y `amountScale` son independientes; restablecer columnas no las modifica. Impresión y generación de archivos aceptan los mismos valores, y los trabajos guardados conservan los solicitados aunque después cambien las preferencias.

| `numberFormat` | Decimales | Negativos |
| --- | --- | --- |
| `standard` (predeterminado) | 2 | Signo |
| `whole` | 0 | Signo |
| `accounting` | 2 | Paréntesis |
| `whole-accounting` | 0 | Paréntesis |

Los valores anteriores conservan su significado. `amountScale` admite `units` (predeterminado, divisor 1), `thousands` (1.000) y `millions` (1.000.000). Impresión, PDF y Excel escalan solo importes monetarios e incluyen una leyenda; cantidades y porcentajes no se escalan. Excel conserva los valores numéricos originales mediante formato de celda, y CSV conserva los datos originales. La presentación en pantalla y los menús se describen en [Reportes del cliente](requerimientos.md#formato-y-escala-del-visor).

#### Listado de artículos

El listado de artículos publica las ocho columnas iniciales descritas en [tipos de reportes](../2026-11-29-Tipos-de-reportes/requerimientos.md) y añade los campos no reservados para configuración y parámetros de `Items` sin duplicar sus alias históricos. Calcula `publicPrice`, `totalQuantity` y las demás reglas configuradas con el mismo compilador que el visor de datos. El catálogo declara que este listado no admite totales, pivote ni ranking en el visor; los parámetros disponibles como filtros siguen el esquema compartido.

Trazabilidad: ERS §3.7.

#### No Ventas y Facturación-Pagos

- No Ventas por cliente presenta Alias, Cliente, Última compra y Monto última compra. Incluye registros con `activeAnalysis` igual a Activo, Sí o Si; si está vacío, utiliza el booleano `IsActive` del origen. Los valores no vacíos distintos prevalecen y no se consideran activos. Las facturas y los recibos de venta configurados excluyen compras dentro del período; la última operación anterior conserva su monto con impuestos. Un monto no recuperable queda vacío.
- No Ventas por artículo presenta código, descripción, fecha/cantidad última venta y fecha/cantidad última compra. Aplica la misma regla de actividad y exige inventario mayor a cero. Suma las líneas del artículo en cada documento; ventas usan Invoice y SalesReceipt, y compras Bill. Las tablas adicionales solo se consultan cuando están configuradas. Sin actividad registrada, fechas y cantidades quedan vacías.
- Los tres reportes conservan el período, filtros y agrupación, pero el catálogo desactiva totales, pivote y TOP N. No se modifica el mecanismo existente que deriva columnas de los filtros. La mención a Tipo Transacción fue corregida por el usuario: no se reclasifica ningún reporte.
- Facturación-Pagos presenta Cliente, Monto facturado, Monto pagado y Tasa pagos. Solo se publica en el catálogo cuando la fuente tiene `Invoice` y una tabla de pagos configurada (`ReceivePayment`, `Payment` o `CustomerPayment`). `SalesReceipt` y `CreditMemo` contribuyen cuando están configurados en la fuente; no se fabrican documentos de tablas ausentes.
- Monto facturado es la suma de facturas y tiquetes electrónicos menos notas de crédito, convertida documento por documento a CRC. Monto pagado es la suma en CRC de los pagos fechados dentro del mismo período, sin vincularlos con las facturas emitidas en ese período.
- Agrupa todos los documentos por Cliente Consolidado; si un cliente no tiene consolidado, conserva su propio nombre. Los pagos sin facturación en el período permanecen como fila con facturación cero. Si la conversión necesaria no está disponible, se reporta en los metadatos de moneda local y el importe o tasa afectado queda vacío, no en cero.
- Tasa pagos es `(Monto pagado / Monto facturado) × 100`, con signo de porcentaje. Cuando el monto facturado es cero o no recuperable, la tasa queda vacía. Los pagos anteriores o posteriores al período y los documentos de facturación fuera del período quedan excluidos.
- La fuente seleccionada debe configurar las tablas y campos requeridos. El catálogo importable declara `ReceivePayment`; las conexiones existentes deben añadirla y sincronizarla para disponer de sus datos. La existencia de una tabla solo en otra fuente de la empresa no habilita este reporte.
