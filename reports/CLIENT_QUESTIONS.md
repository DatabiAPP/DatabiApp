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

- **Pendiente:** Confirmar si los tipos del catálogo y las respuestas deben publicarse en `databi-sharedtypes` para que el frontend los consuma.
- **Validación:** Ejecutar pruebas de integración contra datos reales de cada fuente externa.
- **Pendiente:** Confirmar reglas de redondeo y formato numérico de todos los reportes.
- **Pendiente:** Confirmar tratamiento general de valores nulos, negativos y registros anulados.

## Reportes sin pendientes específicos

- Strategy 1: Facturación agrupada.
- Strategy 2: Facturación total.

Las decisiones del cliente deben reflejarse aquí y también en la sección correspondiente de [REPORTS.md](REPORTS.md).
