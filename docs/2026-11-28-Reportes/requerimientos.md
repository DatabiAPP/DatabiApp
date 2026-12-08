# Requerimientos: API y reglas de reportes

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Alcance, decisiones y contexto

El cliente usa la clave de reporte y el contexto de la fuente, no los pipelines ni las colecciones internas. La fuente y el permiso se validan antes de ejecutar. Las reglas, campos y formatos vigentes están en el proveedor y sus estrategias: no se conservan ejemplos históricos como contrato. Véase [reportes del cliente](../../../Cliente/databi-app/docs/2026-11-28-Reportes/requerimientos.md) y [consolidación monetaria](../2026-11-28-Consolidacion-monetaria/requerimientos.md). Envío y gráficos integrados son [pendientes aprobados](../../constitución.md#roadmap-de-implementación).

### Matriz de responsabilidades

Esta capacidad es el punto de integración del servidor, no el propietario de todas las reglas de reportes.

| Responsabilidad | Documento propietario |
| --- | --- |
| Resolución de fuentes, autorización, rutas, registro de estrategias y ejecución | Este paquete |
| Clasificación, secciones, columnas, capacidades y reglas de negocio de cada tipo | [Tipos de reportes](../2026-11-29-Tipos-de-reportes/requerimientos.md) |
| Conversión, agregación y representación de datos en moneda base | [Consolidación monetaria](../2026-11-28-Consolidacion-monetaria/requerimientos.md) |
| Recetas reutilizables, preferencias persistidas y ciclo de archivos/exportaciones | [Plantillas y archivos](../2026-11-28-Plantillas-y-archivos/requerimientos.md) |
| Navegación, filtros, controles, estados y presentación interactiva | [Reportes del cliente](../../../Cliente/databi-app/docs/2026-11-28-Reportes/requerimientos.md) |
| Contratos públicos, tipos de filtros, columnas y resultados compartidos | [DATABI-SharedTypes](../../../DATABI-SharedTypes/src/reports.ts) |

Los proveedores pueden implementar las decisiones propietarias de otra capacidad, pero no deben moverlas a otro documento ni duplicarlas como contrato independiente.

### Estándar integral para reportes

Este spec orienta la creación y modificación de reportes. Describe contratos y mecanismos existentes y fija criterios para nuevos cambios; no certifica que todos los reportes históricos los cumplan ni agrega capacidades de producto. Las excepciones de cada tipo y sus decisiones de negocio se especifican en [tipos de reportes](../2026-11-29-Tipos-de-reportes/requerimientos.md).

1. **Definir el significado antes de implementar.** Para cada reporte documentar sección y tipo cuando estén definidos, población, fuente y tablas requeridas u opcionales, grano de cada fila, período y campo de fecha de cada operación, fórmula, moneda, agrupación, filtros, columnas y controles permitidos. Precisar qué sucede con datos ausentes, cero, conversiones imposibles y filas sin operación. No confundir pagos realizados en un período con pagos de facturas emitidas en ese período.
2. **Contratos y registro.** Usar los tipos públicos de [SharedTypes](../../../DATABI-SharedTypes/src/reports.ts), la interfaz [ReportStrategy y ReportProvider](../../reports/reportTypes.ts), y el [registro por origen](../../reports/reportRegistry.ts). La definición declara clave, endpoint, columnas, filtros, tablas y capacidades aplicables; los textos visibles se localizan en los catálogos existentes. El proveedor solo publica un reporte cuando sus requisitos de tablas se satisfacen en el ámbito de fuentes que la estrategia realmente consulta. `parameterTables` describe parámetros ofrecidos al usuario; las tablas adicionales necesarias para enriquecer fórmulas no deben ampliar esos filtros.
3. **Seguridad y flujo.** Las [rutas](../../routes/reportRoutes.ts) validan solicitudes y permisos; el [servicio](../../services/reportService.ts) resuelve la fuente autorizada, su empresa y conexión tenant antes de ejecutar la estrategia y aplicar la consulta común. La interfaz nunca sustituye esa autorización. Reportes de origen no soportado o claves inexistentes deben fallar explícitamente, no usar otro proveedor como fallback.
4. **Reglas y agregación.** Cargar defaults y overrides por fuente y tabla mediante [loadReportLogicalRules](../../reports/reportModelUtils.ts) y compilar campos con [compileCalculatedField](../../utils/logicalRuleCompiler.ts), sin reconstruir sus fórmulas en cada reporte. Para medidas compuestas, definir la expresión de negocio una sola vez y reutilizar el Composite y sus operandos para cálculo y descripción; no acoplar conceptos distintos solo porque hoy coincidan sus operaciones. El cálculo por moneda existente usa `queryIndicatorTotals`; Facturación-Pagos usa los términos aditivos del mismo Composite después de agrupar por cliente. Los términos no aditivos se rechazan en esa descomposición.
5. **Moneda y períodos.** En QuickBooks, valorar cada documento antes de sumar o aplicar signos usando los [helpers del origen](../../reports/origins/quickbooksDesktop/homeCurrency.ts) y conservar los [metadatos de moneda local](../../reports/homeCurrency.ts). Distinguir cero conocido de importe incompleto y propagar los motivos: no presentar un parcial como total completo. El período público usa `DD-MM-YYYY`; donde se aplique rango por día completo, validar el calendario y consultar desde el inicio inclusivo hasta el día siguiente exclusivo.
6. **Cliente y exportación.** El [servicio del cliente](../../../Cliente/databi-app/src/api/reportServices.ts) consume el catálogo y el endpoint compartido; el [visor](../../../Cliente/databi-app/src/components/reports/ReportViewer.tsx) reutiliza capacidades, filtros y formato existentes. Estados de carga, vacío y error son distintos. Cuando el reporte admite exportación, preservar significado, selección y datos numéricos; la escala de presentación no modifica cálculos. Las plantillas son configuraciones, no archivos generados.
7. **Aceptación por cambio.** Agregar pruebas focalizadas del cálculo y sus límites, configuración y overrides, ámbito de fuente/empresa, contrato de catálogo y consumidores afectados; comprobar errores y datos parciales. Si se altera una capacidad visible, contrastar pantalla y exportación en navegador autenticado cuando esté disponible. Registrar comandos, evidencia y límites en [validación](validacion.md); una lectura de código o prueba simulada no acredita datos de una fuente real.

Como referencia, [Facturación-Pagos](../../reports/strategies/billingPaymentsByCustomerReportStrategy.ts) aplica este flujo con un Composite aditivo, pagos independientes, consolidación de clientes y valoración previa en CRC; los demás reportes conservan sus propias reglas de negocio.

### Formato, escala y preferencias

Las preferencias de vista se guardan por usuario, fuente y clave de reporte. `numberFormat` y `amountScale` son independientes; restablecer columnas no las modifica. Impresión y generación de archivos aceptan los mismos valores, y los trabajos guardados conservan los solicitados aunque después cambien las preferencias.

| `numberFormat` | Decimales | Negativos |
| --- | --- | --- |
| `standard` (predeterminado) | 2 | Signo |
| `whole` | 0 | Signo |
| `accounting` | 2 | Paréntesis |
| `whole-accounting` | 0 | Paréntesis |

Los valores anteriores conservan su significado. `amountScale` admite `units` (predeterminado, divisor 1), `thousands` (1.000) y `millions` (1.000.000). Impresión, PDF y Excel escalan solo importes monetarios e incluyen una leyenda; cantidades y porcentajes no se escalan. Excel conserva los valores numéricos originales mediante formato de celda, y CSV conserva los datos originales. La presentación en pantalla y los menús se describen en [Reportes del cliente](../../../Cliente/databi-app/docs/2026-11-28-Reportes/requerimientos.md#formato-y-escala-del-visor).

### Listado de artículos

El listado de artículos publica las ocho columnas iniciales descritas en [tipos de reportes](../2026-11-29-Tipos-de-reportes/requerimientos.md) y añade los campos no reservados para configuración y parámetros de `Items` sin duplicar sus alias históricos. Calcula `publicPrice`, `totalQuantity` y las demás reglas configuradas con el mismo compilador que el visor de datos. El catálogo declara que este listado no admite totales, pivote ni ranking en el visor; los parámetros disponibles como filtros siguen el esquema compartido.

Trazabilidad: ERS §3.7.

### No Ventas y Facturación-Pagos

- No Ventas por cliente presenta Alias, Cliente, Última compra y Monto última compra. Incluye registros con `activeAnalysis` igual a Activo, Sí o Si; si está vacío, utiliza el booleano `IsActive` del origen. Los valores no vacíos distintos prevalecen y no se consideran activos. Las facturas y los recibos de venta configurados excluyen compras dentro del período; la última operación anterior conserva su monto con impuestos. Un monto no recuperable queda vacío.
- No Ventas por artículo presenta código, descripción, fecha/cantidad última venta y fecha/cantidad última compra. Aplica la misma regla de actividad y exige inventario mayor a cero. Suma las líneas del artículo en cada documento; ventas usan Invoice y SalesReceipt, y compras Bill. Las tablas adicionales solo se consultan cuando están configuradas. Sin actividad registrada, fechas y cantidades quedan vacías.
- Los tres reportes conservan el período, filtros y agrupación, pero el catálogo desactiva totales, pivote y TOP N. No se modifica el mecanismo existente que deriva columnas de los filtros. La mención a Tipo Transacción fue corregida por el usuario: no se reclasifica ningún reporte.
- Facturación-Pagos presenta Cliente, Monto facturado, Monto pagado y Tasa pagos. Solo se publica en el catálogo cuando la fuente tiene `Invoice` y una tabla de pagos configurada (`ReceivePayment`, `Payment` o `CustomerPayment`). `SalesReceipt` y `CreditMemo` contribuyen cuando están configurados en la fuente; no se fabrican documentos de tablas ausentes.
- Monto facturado es la suma de facturas y tiquetes electrónicos menos notas de crédito, convertida documento por documento a CRC. Monto pagado es la suma en CRC de los pagos fechados dentro del mismo período, sin vincularlos con las facturas emitidas en ese período.
- Agrupa todos los documentos por Cliente Consolidado; si un cliente no tiene consolidado, conserva su propio nombre. Los pagos sin facturación en el período permanecen como fila con facturación cero. Si la conversión necesaria no está disponible, se reporta en los metadatos de moneda local y el importe o tasa afectado queda vacío, no en cero.
- Tasa pagos es `(Monto pagado / Monto facturado) × 100`, con signo de porcentaje. Cuando el monto facturado es cero o no recuperable, la tasa queda vacía. Los pagos anteriores o posteriores al período y los documentos de facturación fuera del período quedan excluidos.
- La fuente seleccionada debe configurar las tablas y campos requeridos. El catálogo importable declara `ReceivePayment`; las conexiones existentes deben añadirla y sincronizarla para disponer de sus datos. La existencia de una tabla solo en otra fuente de la empresa no habilita este reporte.
