# Pendientes para conversar con el cliente

Este archivo consolida las decisiones funcionales y de integración que todavía no están definidas o que no pudieron confirmarse con las fuentes actuales.

Estados usados:

- `Bloqueante`: debe definirse para cerrar correctamente el reporte.
- `Pendiente`: no bloquea la implementación provisional, pero puede cambiar el resultado.
- `Validación`: requiere probar contra datos reales o confirmar el contrato final.

## Prioridad Alta

### Strategy 3: Análisis de facturación y pagos por cliente

- **Bloqueante:** Confirmar la tabla oficial de pagos. `ReceivePayment`, `Payment` y `CustomerPayment` no están definidas en la versión actual de `databi-sharedtypes`.
- **Bloqueante:** Confirmar si los pagos se relacionan por cliente, por factura o mediante una tabla intermedia.
- **Bloqueante:** Confirmar el campo oficial de monto recibido.
- **Bloqueante:** Confirmar el campo oficial de cliente.
- **Pendiente:** Confirmar si la facturación se compara con IVA incluido o únicamente con subtotal.
- **Pendiente:** Definir el redondeo de `paymentRelationPercentage`.
- **Validación:** Probar el reporte con una fuente externa que tenga pagos configurados.

### Strategy 5: Antigüedad de cuentas por cobrar

- **Bloqueante:** Confirmar la regla oficial para identificar facturas no pagadas. Actualmente se usa `IsPaid = false` y `BalanceRemaining > 0`.
- **Bloqueante:** Confirmar la fecha de corte. Actualmente se usa `endDate`.
- **Bloqueante:** Confirmar la fecha base de vencimiento: `DueDate`, `TxnDate` u otra.
- **Bloqueante:** Confirmar la fuente oficial de abonos: `AppliedAmount`, una tabla de pagos o una combinación.
- **Pendiente:** Confirmar los nombres finales de las categorías de antigüedad.
- **Pendiente:** Definir el tratamiento de facturas sin `DueDate` y con más de 90 días.
- **Pendiente:** Confirmar si el monto incluye IVA y si `BalanceRemaining` es el saldo oficial.

## Consolidación monetaria en CRC: revisión del 16 de noviembre de 2026

- El adaptador recupera importes inválidos o ausentes mediante campos equivalentes del mismo documento antes de descartarlos. Prioriza el equivalente nativo aplicable y usa la tasa positiva del movimiento como respaldo. No usa tasas actuales/promedio ni une transacciones por nombres.
- Notas de crédito USD: se usa ExchangeRate del documento cuando está configurado y sincronizado. Se corrigió el catálogo propuesto para incluirlo y retirar TotalAmountInHomeCurrency, que el conector no admite para CreditMemo. El adaptador conserva compatibilidad con equivalentes ya presentes en datos locales, sin suponer que existan en Skyvia.
- `customer-list`: no ofrece consolidado CRC. Se retiró la valoración del saldo del pipeline y sus metadatos sin consumidores; saldo, límite y disponible conservan su moneda original.
- `accounts-receivable-aging`: importe recuperado y saldo nativo específico (BalanceRemainingInHomeCurrency) o tasa de factura; un saldo nunca toma el total nativo por coincidencia numérica. Abonos CRC conservan AppliedAmount conocido; abonos USD siguen no disponibles sin equivalente fiable. No se infieren cobros restando saldo al total. El corte histórico y ajustes siguen pendientes de conciliación real.
- `billing-payments-by-customer`: facturación recuperada por factura; cobros valorados por el propio pago y su moneda/tasa. Solo la ausencia comprobada de pagos en el alcance equivale a cero. El porcentaje sigue excluido del consolidado monetario.
- Si quedan importes irrecuperables, la suma válida se marca como parcial y conserva motivos; si ninguno es válido, devuelve null y muestra “No disponible”. Cero conocido y ausencia son estados distintos. Los indicadores preservan el error 422 si no existe ningún importe original válido de un operando. Una fórmula agregada no aditiva incompleta no produce un parcial calculado como si fuera completo.
- SharedTypes se consume localmente. Contiene contrato neutral y suma exacta de importes valorados; las reglas QBD permanecen en el adaptador del servidor.

La cobertura está probada con MongoDB temporal y fixtures, sin consultar producción. Falta comparar la muestra sincronizada contra QuickBooks Desktop y confirmar la política de redondeo, selección de campos y ajustes antes de declarar conciliación contable.

## Prioridad Media

### Strategy 4: Listado de clientes

- **Pendiente:** Confirmar el tratamiento de saldos negativos, límites nulos y clientes sin límite de crédito.
- **Pendiente:** Definir los filtros iniciales: estado, ciudad, tipo de cliente, condición de crédito u otros.
- **Validación:** Confirmar en datos reales que `available = creditLimit - balance` sea la regla correcta.

### Strategy 6: Clientes sin ventas

- **Pendiente:** Confirmar la fuente oficial del ejecutivo: `Customer.SalesRepName`, `Invoice.SalesRepName`, un parámetro enriquecido u otra relación.
- **Pendiente:** Confirmar si la relación debe exigir `CustomerId` o permitir el nombre como respaldo.
- **Pendiente:** Definir el comportamiento y texto para clientes sin compras históricas.
- **Pendiente:** Confirmar si facturas anuladas, pendientes o con monto cero cuentan como ventas.
- **Pendiente:** Confirmar si la última compra debe considerar todas las facturas o solo facturas válidas/pagadas.

### Strategy 7: Listado de artículos

- **Pendiente:** Confirmar el cálculo de `availableQuantity`: solo `QuantityOnHand` o también pedidos, reservas y `QuantityOnSalesOrder`.
- **Pendiente:** Confirmar si `suggestedPrice` corresponde a `publicPrice`.
- **Pendiente:** Definir qué hacer cuando no exista `publicPrice`.
- **Pendiente:** Confirmar si `iva` debe ser `SalesTaxCodeName`, `VATRate` o ambos.
- **Pendiente:** Confirmar si `price` incluye IVA.

### Strategy 8: Listado de artículos y costos

- **Bloqueante:** Definir el campo oficial de costo: `PurchaseCost`, `AverageCost`, otro campo o un costo calculado.
- **Pendiente:** Confirmar si debe usarse `TotalValue` en lugar de calcular `availableQuantity * cost`.
- **Pendiente:** Confirmar el cálculo de existencias disponibles y el tratamiento de existencias negativas o costo faltante.
- **Validación:** Comparar el valor calculado contra la valoración esperada en datos reales.

### Strategy 9: Artículos sin ventas

- **Pendiente:** Definir el comportamiento para artículos sin ventas históricas: `null`, texto explicativo o exclusión.
- **Pendiente:** Confirmar si líneas anuladas, pendientes o con cantidad cero cuentan como ventas.
- **Pendiente:** Confirmar si la fecha de salida es únicamente última venta o la última operación entre venta y compra.
- **Bloqueante si se requieren compras:** Confirmar las tablas y reglas de compras, probablemente `PurchaseOrder` y `PurchaseOrderLineItem`.
- **Pendiente:** Confirmar si la relación debe exigir `ItemId` o permitir `ItemName` como respaldo.

## Decisiones generales

- **Resuelto:** Los contratos se consumen desde SharedTypes local en cliente y servidor; este flujo no requiere publicación.
- **Validación:** Ejecutar pruebas de integración contra datos reales de cada fuente externa.
- **Pendiente:** Confirmar reglas de redondeo y formato numérico de todos los reportes.
- **Pendiente:** Confirmar tratamiento general de valores nulos, negativos y registros anulados.

## Definiciones de facturación y ventas

Las Strategies 1 y 2 y ventas comparten los límites de conciliación, IVA, base contable y selección de documentos documentados a continuación. Sus pruebas locales no sustituyen esa conciliación.

Las decisiones del cliente deben reflejarse aquí y también en la sección correspondiente de [REPORTS.md](REPORTS.md).


## Algoritmo y contraste con QuickBooks Desktop (16 de noviembre de 2026)

### Tres importes distintos por documento

La referencia qbXML de Intuit diferencia subtotal, impuesto y total. El subtotal del encabezado suma las líneas antes de impuestos; no es una línea de tipo ItemSubtotal ni el subtotal de una agrupación de DATABI.

| Documento | Subtotal antes de impuestos | Impuesto | Total documental usado por defecto | No sustituir por |
| --- | --- | --- | --- | --- |
| Factura | Invoice.Subtotal | Invoice.SalesTaxTotal | invoiceBilling = Subtotal + SalesTaxTotal | BalanceRemaining o AppliedAmount |
| Recibo de venta | SalesReceipt.Subtotal | SalesReceipt.SalesTaxTotal | salesReceiptBilling = TotalAmount | Un cobro separado de factura |
| Nota de crédito | CreditMemo.Subtotal | CreditMemo.SalesTaxTotal | creditMemoBilling = Subtotal + SalesTaxTotal | CreditRemaining o su equivalente local |

En CreditMemo y SalesReceipt, Intuit define TotalAmount como Subtotal + SalesTaxTotal. Invoice expone subtotal, impuesto, importe aplicado y saldo; el TotalAmount del catálogo sincronizado es un campo del contrato del conector, no una prueba de que todos los encabezados qbXML expongan el mismo campo. No se recalculan descuentos, bases exentas o IVA a partir de un porcentaje fijo: se conservan los importes del documento. Los parámetros configurados por fuente pueden reemplazar las fórmulas predeterminadas; esta revisión no migra esas configuraciones.

### Orden de cálculo vigente

1. Seleccionar fuentes autorizadas y documentos por fecha de emisión (TxnDate) dentro del intervalo inclusivo solicitado; internamente se usa inicio incluido y día posterior al fin excluido.
2. Cargar los parámetros predeterminados y sus reemplazos configurados por fuente/tabla; compilar las expresiones con el compilador existente y aritmética decimal.
3. Validar entradas como decimales finitos. Conservar el campo válido. Si falta o es inválido, intentar recuperar Subtotal = TotalAmount − SalesTaxTotal, SalesTaxTotal = TotalAmount − Subtotal, o TotalAmount = Subtotal + SalesTaxTotal, usando campos conocidos del mismo documento. Dos componentes ausentes no permiten reconstruir su desglose a partir de un total solo. No se presume impuesto cero ni se corrigen inconsistencias numéricas con una elección arbitraria.
4. Calcular cada medida original y su equivalente CRC por documento, antes de agrupar. Un documento CRC conserva el importe. En USD se prioriza el equivalente nativo de la misma medida disponible; para un total, el total nativo solo se usa si el importe calculado coincide con el total original recuperado. Un saldo requiere su campo nativo específico. Si no hay equivalente, un cero conocido sigue siendo cero; para otro importe se multiplica por la tasa positiva de esa transacción. No se infiere una tasa dividiendo totales ni se usa una tasa actual/promedio.
5. Sumar cada operando por moneda original y aplicar una vez la fórmula agregada: facturación = facturas − notas; ventas netas = facturas + recibos − notas. Los créditos conservan su importe de origen y se restan una vez; no se aplica valor absoluto ni se invierte previamente el signo. Una nota aplicada por completo sigue restando su importe emitido, aunque CreditRemaining sea cero. Los cobros de facturas no se agregan de nuevo como ventas.
6. Sumar equivalentes CRC elegibles para el consolidado, sin volver a convertir totales. No volver a sumar filas sintéticas de subtotales/resúmenes. Si faltan equivalentes, los operadores aditivos permiten un resultado explícitamente parcial; si no hay ninguno válido, el resultado es null. Una razón con importe no nulo identifica parcialidad. Esta política de recuperación/parciales es una decisión de DATABI solicitada por el usuario; no se atribuye al comportamiento de QuickBooks. Las fórmulas no aditivas incompletas no producen ratios inventados. Los indicadores conservan error 422 si un operando tiene documentos pero ningún importe original válido.

Ejemplo de regresión, todos en USD y con impuestos: factura 100 + 13, tasa 520; recibo 50 + 6,5 con total nativo CRC 28.815; nota 20 + 2,6, tasa 515 y crédito disponible cero. Ventas documentales originales = 113 + 56,5 − 22,6 = USD 146,9. Consolidado = 58.760 + 28.815 − 11.639 = CRC 75.936. La nota usa su propia tasa, aunque se aplique a una factura con otra tasa. Un total USD agregado multiplicado por una tasa única no reproduce ese cálculo.

### Ventas sin IVA y ubicación del subtotal

**El indicador vigente llamado ventas netas incluye IVA por defecto.** Su composición documental coincide con la solicitada, pero no equivale automáticamente al ingreso sin impuestos de un reporte de ventas o de resultados de QuickBooks.

Para un indicador explícito de ventas sin IVA:

	ventas_sin_IVA = sum(Invoice.Subtotal) + sum(SalesReceipt.Subtotal) − sum(CreditMemo.Subtotal)
	IVA_neto = sum(Invoice.SalesTaxTotal) + sum(SalesReceipt.SalesTaxTotal) − sum(CreditMemo.SalesTaxTotal)

Estas expresiones describen un indicador adicional, no una modificación aplicada a las fórmulas configuradas. En una cobertura compatible, total documental neto = ventas sin IVA + IVA neto.

Sí puede conocerse subtotal de notas y recibos, directamente desde su encabezado o restando impuesto real del total. Su subtotal local exige tasa del documento o equivalentes fiables para ese desglose. Un total local conocido, sin tasa ni impuesto/subtotal local, no demuestra cómo distribuir el redondeo entre base e impuesto; no debe repartirse por proporción ni aplicando un IVA fijo.

Un subtotal que combina los tres tipos pertenece al reporte de ventas como medida «Subtotal neto de ventas» o «Ventas sin IVA», junto a «IVA neto» y «Total documental neto». No corresponde colocarlo como atributo de una nota o un recibo individual. El subtotal propio de cada documento sí pertenece a su detalle. La lectura y recuperación QBD pertenecen al adaptador del servidor; SharedTypes transporta definiciones, descripciones y valores genéricos, sin ejecutar reglas QBD. El catálogo existente de campos por origen se mantiene en su ubicación actual.

### Aplicación por reporte y límites temporales

- Facturas: agrupa por cliente/moneda y presenta subtotal, IVA y el importe configurado. No resta pagos para calcular ventas.
- Facturación total: facturas menos notas, sin recibos. La columna con clave pública subtotal representa facturas con IVA por defecto y conserva la etiqueta «Subtotal» solicitada por el usuario.
- Ventas netas: facturas más recibos menos notas, por fecha de cada documento. No suma ReceivePayment. Esta consulta documental no reproduce por sí sola el reporte contable completo de QuickBooks, cuya base y filtros también importan.
- Facturación/pagos: compara facturas emitidas con pagos recibidos dentro del período por cliente/moneda, usando la tasa del propio pago. Actualmente devuelve clientes con facturación en ese período; no prueba imputación del cobro a esas mismas facturas. El porcentaje de fila usa pagos/facturación × 100 cuando la facturación es positiva; conserva el comportamiento existente de cero cuando no lo es. No es una medida monetaria consolidable.
- Clientes: informa saldo actual de la ficha; no reconstruye saldo mediante ventas netas. No tiene consolidado monetario CRC.
- Antigüedad: selecciona facturas emitidas en el intervalo con IsPaid = false y saldo positivo; informa saldo/aplicados sincronizados y calcula días respecto al fin del intervalo. AppliedAmount puede incluir pagos y créditos; no es efectivo cobrado durante el intervalo ni una reconstrucción histórica de cartera al corte. Sus tramos actuales (hasta 30, 60, 90 y fuera de rango) conservan la configuración existente.

**Pendiente de conciliación:** QuickBooks permite reportes de caja y devengo, y ajustes por cuentas/líneas. La consulta actual solo filtra fechas de documento; todavía no añade exclusión explícita de IsPending ni reconstruye anulaciones/eliminaciones, asientos y ajustes fuera de las tres tablas. Las operaciones de ajustes fiscales también pueden usar notas/recibos. Conciliar ingresos contables exige definir base y elegibilidad y revisar esas líneas, no solo cambiar de total a subtotal. Tampoco se corrigen aquí las conversiones heredadas a cero en algunos importes originales de clientes/antigüedad; la nueva valoración CRC sí conserva ausencia y motivos. No declarar equivalencia contable completa hasta contrastar una muestra sincronizada con el mismo reporte, período, filtros y base en Desktop.

### Corrección del contrato propuesto para notas USD

La referencia CreditMemoQuery contiene ExchangeRate y CreditRemainingInHomeCurrency; no ofrece un TotalAmountInHomeCurrency del encabezado como SalesReceiptQuery. El conector del proyecto ya excluye ese total no seleccionable. Se reemplaza la sugerencia inválida de CreditMemo por ExchangeRate y se añade su alias; se conserva compatibilidad con datos locales que ya contengan un total equivalente. Las conexiones persistidas no se migran ni sincronizan automáticamente: necesitan configurar/sincronizar la tasa mediante el flujo existente y verificar que Skyvia la exponga. Añadir la sugerencia al catálogo no rellena documentos históricos por sí solo.

### Ayuda en pantalla y referencias

Los iconos de información muestran fórmulas, con operandos resueltos mediante los nombres vigentes de columnas/campos. Facturas recibe la fórmula configurada desde el proveedor; no supone siempre subtotal + IVA. Disponible muestra «Límite de Crédito - Saldo». Saldo de clientes y todas las columnas Moneda carecen de ayuda. Comparativas y pivotes conservan la fórmula de cada medida; sus diferencias/porcentajes muestran su propio cálculo. Se usa el catálogo español y un único contenido por ayuda, sin duplicar description y logicalExpression.

Si faltan subtotal e impuesto, pero existe TotalAmount válido, la fórmula documental por defecto recupera ese total. No se aplica esta equivalencia cuando hay una fórmula personalizada o un componente calculado sobrescrito. Para notas de crédito, TotalAmount × ExchangeRate permite valorar el total emitido aunque CreditRemaining sea cero; CreditRemainingInHomeCurrency nunca lo sustituye. Los casos con tasa ausente mantienen el motivo de no disponibilidad.

Fuentes primarias consultadas (QuickBooks Desktop, no QBO):

- [InvoiceQuery](https://developer.intuit.com/app/developer/qbdesktop/docs/api-reference/qbdesktop/invoicequery), respuesta: Subtotal, SalesTaxTotal, AppliedAmount, BalanceRemaining, ExchangeRate e IsPending.
- [CreditMemoQuery](https://developer.intuit.com/app/developer/qbdesktop/docs/api-reference/qbdesktop/creditmemoquery), respuesta: Subtotal, SalesTaxTotal, TotalAmount, CreditRemaining, ExchangeRate y CreditRemainingInHomeCurrency.
- [SalesReceiptQuery](https://developer.intuit.com/app/developer/qbdesktop/docs/api-reference/qbdesktop/salesreceiptquery), respuesta: Subtotal, SalesTaxTotal, TotalAmount, TotalAmountInHomeCurrency e IsPending.
- [SDK Programmer Guide](https://static.developer.intuit.com/resources/QBSDK_ProGuide.pdf), Multicurrency Effect on Transaction Amounts and Balances: valor extranjero × tasa de esa transacción.
- [Differentiate Cash and Accrual basis](https://quickbooks.intuit.com/learn-support/en-us/help-article/report-management/differentiate-cash-accrual-basis/L3RvRm1vW_US_en_US).
- [Review sales tax reports](https://quickbooks.intuit.com/learn-support/en-us/help-article/run-reports/review-sales-tax-reports/L3sJq330r_US_en_US), separa ventas gravadas/no gravadas e impuesto a pagar.
- [Process sales tax adjustment](https://quickbooks.intuit.com/learn-support/en-us/help-article/sales-taxes/process-sales-tax-adjustment/L46isBM3Z_US_en_US), muestra por qué tipos de documento solos no garantizan ingreso contable.
