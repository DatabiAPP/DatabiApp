# Reportes

## Objetivo

El frontend conoce únicamente:

- La clave pública del reporte.
- Los filtros funcionales que necesita mostrar.
- El `externalDbId` de la conexión sobre la que se ejecutará el reporte.

El frontend no conoce:

- El nombre de las tablas internas.
- Los nombres de las colecciones tenant.
- Los pipelines de MongoDB.
- La estructura de los modelos dinámicos.
- La forma de resolver la conexión tenant.
- Los nombres de campos técnicos usados por QuickBooks.

Cada reporte está implementado como una Strategy independiente y se registra en un registry común.

## Flujo general

```text
Frontend
   |
   | GET /reports
   | POST /reports/:reportKey/run
  | POST /reports/:reportKey/export
   v
reportController
   |
   v
reportService.executeReport()
   |
   +--> valida sesión
   +--> obtiene externalDb por externalDbId
   +--> verifica acceso del usuario a la compañía
   +--> resuelve la conexión tenant
   +--> obtiene la Strategy desde reportRegistry
   +--> valida filtros
   +--> ejecuta la consulta específica
   v
Respuesta del reporte
```

## Endpoints

### Obtener el catálogo

```http
GET /reports
```

Respuesta actual:

```json
[
  {
    "key": "invoices",
    "label": "Facturación",
    "filters": [
      { "key": "startDate", "type": "date", "required": true },
      { "key": "endDate", "type": "date", "required": true }
    ]
  },
  {
    "key": "total-billing",
    "label": "Facturación total",
    "filters": [
      { "key": "startDate", "type": "date", "required": true },
      { "key": "endDate", "type": "date", "required": true }
    ]
  },
  {
    "key": "billing-payments-by-customer",
    "label": "Análisis de facturación y pagos por cliente",
    "filters": [
      { "key": "startDate", "type": "date", "required": true },
      { "key": "endDate", "type": "date", "required": true }
    ]
  },
  {
    "key": "customer-list",
    "label": "Listado de clientes",
    "filters": []
  },
  {
    "key": "accounts-receivable-aging",
    "label": "Antigüedad de cuentas por cobrar",
    "filters": [
      { "key": "startDate", "type": "date", "required": true },
      { "key": "endDate", "type": "date", "required": true }
    ]
  },
  {
    "key": "customers-without-sales",
    "label": "Clientes sin ventas",
    "filters": [
      { "key": "startDate", "type": "date", "required": true },
      { "key": "endDate", "type": "date", "required": true }
    ]
  },
  {
    "key": "item-list",
    "label": "Listado de artículos",
    "filters": []
  },
  {
    "key": "item-costs",
    "label": "Listado de artículos y costos",
    "filters": []
  },
  {
    "key": "items-without-sales",
    "label": "Artículos sin ventas",
    "filters": [
      { "key": "startDate", "type": "date", "required": true },
      { "key": "endDate", "type": "date", "required": true }
    ]
  }
]
```

El catálogo permite que el frontend construya la selección de reportes y sus filtros sin duplicar la definición en código.

### Ejecutar un reporte

```http
POST /reports/:reportKey/run
Content-Type: application/json
Cookie: databi_session=...
```

Body común:

```json
{
  "externalDbId": "6a892d05836908e566a2227a",
  "filters": {
    "startDate": "2026-01-01",
    "endDate": "2026-01-31"
  }
}
```

### Comparación contra el año anterior

La comparación es una capacidad común del pipeline de reportes. No se implementa
dentro de una Strategy: el servicio ejecuta la misma Strategy para el período
actual y para el período desplazado, y luego calcula los totales globales de las
columnas numéricas del reporte.

El cliente activa la comparación enviando:

```json
{
  "externalDbId": "6a892d05836908e566a2227a",
  "filters": {
    "startDate": "01-01-2026",
    "endDate": "31-01-2026"
  },
  "comparison": {
    "enabled": true,
    "offsetYears": -1
  }
}
```

`offsetYears` es `-1` para el año anterior. El backend conserva el mismo
rango de días y meses y desplaza ambas fechas. Si el rango contiene el 29 de
febrero y el año destino no es bisiesto, la fecha se ajusta al último día de
febrero.

Un reporte expone el control de comparación si cumple estas condiciones:

1. Tiene filtros `startDate` y `endDate`.
2. Sus filas tienen columnas numéricas comparables.

La Strategy continúa siendo responsable de consultar y agregar sus propios
datos. El pipeline común genera para el total general las columnas `current_*`,
`previous_*`, `change_*` y `changePercent_*`.

La respuesta conserva el resultado normal y agrega `comparison`:

```json
{
  "comparison": {
    "periods": {
      "current": {
        "key": "2026",
        "startDate": "01-01-2026",
        "endDate": "31-01-2026"
      },
      "previous": {
        "key": "2025",
        "startDate": "01-01-2025",
        "endDate": "31-01-2025"
      }
    },
    "data": [
      {
        "comparisonLabel": "Total general",
        "current_total": 1200,
        "previous_total": 1000,
        "change_total": 200,
        "changePercent_total": 20
      }
    ]
  }
}
```

Para agregar un nuevo reporte compatible, la implementación debe asegurar que
sus filtros de fecha sean validados por la Strategy y marcar como numéricas las
columnas que deben compararse. No debe agregar una segunda implementación de
paginación, desplazamiento de fechas o cálculo de variaciones dentro de la
Strategy.

`externalDbId` indica sobre qué conexión se ejecutará el reporte. El backend obtiene desde esa conexión la compañía propietaria y la base de datos tenant correspondiente.

### Exportación completa

```http
POST /reports/:reportKey/export
Content-Type: application/json
Cookie: databi_session=...
```

El endpoint de exportación recibe el mismo body que `run`, incluyendo filtros,
agrupación, búsqueda, ordenamiento y comparación. Reutiliza la misma Strategy y
el mismo pipeline de consulta, pero desactiva únicamente la paginación. Por eso
Excel, PDF e impresión pueden trabajar con todas las filas filtradas sin mover
la lógica de negocio al frontend.

La respuesta mantiene el contrato de ejecución (`data`, `summary`, `comparison`)
y puede ser transformada por adaptadores independientes de formato en el cliente.
La vista normal continúa usando `/run` paginado para no cargar todo el resultado
en pantalla.

### Total general

El pipeline común genera automáticamente un `summary` para cualquier reporte
cuya definición tenga columnas numéricas. El resumen contiene la etiqueta
localizada `Total general` y la suma de cada columna numérica.

La estrategia no necesita construir este resumen. Si el reporte ya devuelve uno
propio, el pipeline lo conserva y lo recalcula después de aplicar búsqueda y
filtros. Las filas marcadas como `rowType: 'subtotal'` no se vuelven a sumar.

Por eso reportes como `invoices`, `total-billing` y otros reportes con métricas
numéricas muestran el total general usando el mismo contrato y el mismo
componente de resultados.

### Cómo llamar una Strategy

El consumidor no llama directamente a una clase o archivo de Strategy. Debe usar
la clave pública `reportKey` en el endpoint:

```http
POST /reports/{reportKey}/run
```

Ejemplo para ejecutar la Strategy de listado de clientes:

```http
POST /reports/customer-list/run
Content-Type: application/json
Cookie: databi_session=...
```

```json
{
  "externalDbId": "6a892d05836908e566a2227a",
  "filters": {}
}
```

El backend resuelve internamente `customer-list` en `reportRegistry`, valida la
sesión, la conexión y los filtros, y luego ejecuta la Strategy correspondiente.
Las llamadas y respuestas de ejemplo de las nueve Strategies están en
[REPORT_EXAMPLES.md](REPORT_EXAMPLES.md).

## Seguridad y autorización

La ejecución requiere una sesión válida en la cookie `databi_session`.

En producción, cuando el frontend y el backend están desplegados en dominios
distintos, el backend debe tener configuradas estas variables:

```env
FRONTEND_BASE_URL=https://tu-frontend.vercel.app
CORS_ALLOWED_ORIGINS=https://tu-frontend.vercel.app
SESSION_COOKIE_SECURE=true
SESSION_COOKIE_SAMESITE=none
```

`CORS_ALLOWED_ORIGINS` acepta varios orígenes separados por comas. El valor de
`NEXT_PUBLIC_API_URL` del frontend debe apuntar al mismo backend.

El backend realiza estas validaciones:

1. La sesión existe y no está vencida.
2. `externalDbId` tiene formato válido.
3. La conexión externa existe.
4. La conexión tiene `companyId`.
5. La compañía existe y tiene `dataDbName`.
6. El usuario autenticado pertenece a `companyIds` de esa compañía.
7. La tabla requerida por la Strategy existe dentro de la conexión.

El frontend puede enviar el identificador de la conexión seleccionada, pero no puede usarlo para acceder a una compañía a la que el usuario no pertenece.

## Formato de fechas

Los filtros deben utilizar `DD-MM-AAAA`:

```json
{
  "startDate": "01-01-2026",
  "endDate": "31-01-2026"
}
```

El rango es inclusivo para ambas fechas. Internamente se consulta desde `startDate` hasta antes del día siguiente a `endDate`, por lo que se incluyen todos los registros del último día.

## Strategy 1: Facturación agrupada

### Identificador

```text
invoices
```

### Propósito

Agrupa las facturas por cliente para obtener subtotales, IVA y total acumulado por cliente.

### Tabla interna

```text
Invoice
```

### Campos internos usados

- `TxnDate`: fecha de la factura.
- `CustomerName`: cliente.
- `Subtotal`: subtotal.
- `SalesTaxPercentage`: porcentaje de IVA.

Estos nombres son detalles del backend y no forman parte del contrato que debe conocer el frontend.

### Respuesta de ejemplo

```json
{
  "report": "invoices",
  "filters": {
    "startDate": "2026-01-01",
    "endDate": "2026-01-31"
  },
  "data": [
    {
      "customerName": "Amrhein Perry Konrad",
      "subtotal": 125000,
      "iva": 16250,
      "total": 141250
    },
    {
      "customerName": "Costa Rica En Bicicleta",
      "subtotal": 85000,
      "iva": 11050,
      "total": 96050
    }
  ]
}
```

El IVA se calcula así por cada factura:

```text
iva = subtotal * (SalesTaxPercentage / 100)
total = subtotal + iva
```

Luego se agrupan los valores por `CustomerName`.

## Strategy 2: Facturación total

### Identificador

```text
total-billing
```

### Propósito

Mostrar un listado general de facturas dentro de un rango de fechas.

### Tabla interna

```text
Invoice
```

### Campos de salida

| Campo      | Descripción                                            |
| ---------- | ------------------------------------------------------ |
| `date`     | Fecha de la factura                                    |
| `number`   | Número de factura, actualmente obtenido de `RefNumber` |
| `customer` | Cliente                                                |
| `subtotal` | Subtotal de la factura                                 |
| `iva`      | IVA calculado                                          |
| `total`    | Subtotal más IVA                                       |

### Respuesta de ejemplo

```json
{
  "report": "total-billing",
  "filters": {
    "startDate": "2026-01-01",
    "endDate": "2026-01-31"
  },
  "data": [
    {
      "date": "2026-01-05T00:00:00.000Z",
      "number": "FAC-1001",
      "customer": "Amrhein Perry Konrad",
      "subtotal": 100000,
      "iva": 13000,
      "total": 113000
    },
    {
      "date": "2026-01-18T00:00:00.000Z",
      "number": "FAC-1002",
      "customer": "Costa Rica En Bicicleta",
      "subtotal": 50000,
      "iva": 6500,
      "total": 56500
    }
  ]
}
```

El reporte 2 no calcula pagos ni relación de pagos. Sus reglas son únicamente:

```text
iva = subtotal * (SalesTaxPercentage / 100)
total = subtotal + iva
```

### Regla pendiente de confirmar

No hay reglas pendientes para este reporte según la definición actual del cliente.

## Strategy 3: Análisis de facturación y pagos por cliente

### Identificador

```text
billing-payments-by-customer
```

### Propósito

Comparar la facturación total con los pagos recibidos, agrupando ambos valores por cliente y por rango de fechas.

### Fuente de facturación

La fuente actual es la tabla `Invoice`, porque es la única tabla configurada en el mockup y contiene los campos necesarios para calcular la facturación:

- `TxnDate`: fecha de factura.
- `CustomerName`: cliente.
- `Subtotal`: subtotal.
- `SalesTaxPercentage`: porcentaje de IVA.

La elección definitiva de la fuente de facturación queda pendiente de confirmación con el cliente si posteriormente se incorpora otra tabla más adecuada.

### Fuente de pagos

La Strategy busca una tabla configurada con alguno de estos nombres:

1. `ReceivePayment`
2. `Payment`
3. `CustomerPayment`

La tabla seleccionada debe tener parámetros configurados para:

- Fecha: `TxnDate`, `PaymentDate` o `Date`.
- Cliente: `CustomerName`, `Customer` o `CustomerRef`.
- Monto: `TotalAmt`, `TotalAmount`, `Amount`, `PaymentAmount` o `ReceivedAmount`.

### Campos de salida

| Campo                       | Descripción                                   |
| --------------------------- | --------------------------------------------- |
| `customer`                  | Cliente                                       |
| `totalBilling`              | Facturación total del cliente, incluyendo IVA |
| `paymentsReceived`          | Pagos recibidos del cliente                   |
| `paymentRelationPercentage` | Porcentaje de pagos sobre facturación         |

### Respuesta de ejemplo

```json
{
  "report": "billing-payments-by-customer",
  "filters": {
    "startDate": "2026-01-01",
    "endDate": "2026-01-31"
  },
  "data": [
    {
      "customer": "Amrhein Perry Konrad",
      "totalBilling": 141250,
      "paymentsReceived": 100000,
      "paymentRelationPercentage": 70.796460177
    },
    {
      "customer": "Costa Rica En Bicicleta",
      "totalBilling": 96050,
      "paymentsReceived": 96050,
      "paymentRelationPercentage": 100
    }
  }
}
```

La regla es:

```text
paymentRelationPercentage = (paymentsReceived / totalBilling) * 100
```

Si un cliente tiene facturación pero no tiene pagos dentro del rango, se devuelve `paymentsReceived: 0` y la relación es `0`.

### Pendientes para hablar con el cliente

- Confirmar el nombre real de la tabla de pagos.
- Confirmar si la fuente oficial es `ReceivePayment`, otra tabla o una combinación de tablas.
- Confirmar el campo exacto del monto recibido.
- Confirmar el campo exacto de cliente.
- Confirmar si los pagos deben relacionarse directamente por cliente o mediante factura, por ejemplo usando `RefNumber`, `TxnID` o una tabla intermedia.
- Confirmar cómo tratar pagos sin cliente o clientes con nombres inconsistentes entre `Invoice` y la tabla de pagos.
- Confirmar si la facturación debe incluir IVA o compararse usando únicamente subtotal.
- Confirmar el redondeo del porcentaje de relación de pagos.

## Strategy 4: Listado de clientes

### Identificador

```text
customer-list
```

### Propósito

Mostrar información general y crediticia de los clientes. Este reporte no utiliza
rangos de fechas por el momento.

### Tabla interna

La tabla es `Customer`, según la definición de `databi-sharedtypes`.

Los campos físicos oficiales son:

- `FullName`: nombre del cliente.
- `Phone`: teléfono.
- `Email`: correo electrónico.
- `Balance`: saldo.
- `CreditLimit`: límite de crédito.

`alias` y `contact` corresponden a parámetros enriquecidos definidos para la
tabla de clientes, por lo que se leen con esos nombres canónicos cuando estén
disponibles en la fila.

### Filtros

Actualmente no hay filtros definidos:

```json
{
  "externalDbId": "6a892d05836908e566a2227a",
  "filters": {}
}
```

La Strategy conserva los filtros recibidos, aunque todavía no los utiliza. Esto
permite agregar filtros como estado, tipo de cliente, ciudad o condición de
crédito sin cambiar el endpoint ni el contrato general.

### Campos de salida

| Campo         | Descripción                  |
| ------------- | ---------------------------- |
| `alias`       | Alias del cliente            |
| `name`        | Nombre del cliente           |
| `contact`     | Persona o dato de contacto   |
| `phone`       | Teléfono                     |
| `email`       | Correo electrónico           |
| `balance`     | Saldo del cliente            |
| `creditLimit` | Límite de crédito            |
| `available`   | Crédito disponible calculado |

### Respuesta de ejemplo

```json
{
  "report": "customer-list",
  "filters": {},
  "data": [
    {
      "alias": "ACME",
      "name": "ACME S.A.",
      "contact": "María Pérez",
      "phone": "+506 2222-2222",
      "email": "contacto@acme.example",
      "balance": 350000,
      "creditLimit": 1000000,
      "available": 650000
    }
  ]
}
```

### Regla de disponible

La implementación actual calcula:

```text
available = creditLimit - balance
```

### Pendientes para hablar con el cliente

- Confirmar el nombre real de la tabla de clientes.
- Confirmar los nombres de los campos de alias, nombre, contacto, teléfono,
  correo, saldo y límite de crédito.
- Confirmar si `available` debe calcularse como `creditLimit - balance` o si la
  fuente externa tiene un campo oficial de disponible que debe prevalecer.
- Confirmar cómo tratar saldos negativos, límites de crédito nulos y clientes
  sin límite de crédito.
- Definir los filtros iniciales y su comportamiento, por ejemplo estado del
  cliente, ciudad, tipo de cliente o condición de crédito.

## Strategy 5: Antigüedad de cuentas por cobrar

### Identificador

```text
accounts-receivable-aging
```

### Propósito

Mostrar las facturas pendientes agrupadas por cliente, clasificadas por
antigüedad y totalizadas por cliente.

### Tabla interna

```text
Invoice
```

### Filtros

Utiliza un rango de fechas inclusivo sobre `TxnDate`, la fecha de la factura:

```json
{
  "externalDbId": "6a892d05836908e566a2227a",
  "filters": {
    "startDate": "2026-01-01",
    "endDate": "2026-01-31"
  }
}
```

La implementación actual usa `endDate` como fecha de corte provisional.

### Campos internos oficiales

- `TxnDate`: fecha de la factura.
- `RefNumber`: número de factura.
- `CustomerName`: cliente.
- `DueDate`: fecha de vencimiento provisional.
- `Subtotal` + `SalesTaxTotal`: monto total de la factura.
- `AppliedAmount`: abonos aplicados.
- `BalanceRemaining`: saldo pendiente.
- `IsPaid`: estado de pago.

### Campos de salida por factura

| Campo           | Descripción                                       |
| --------------- | ------------------------------------------------- |
| `date`          | Fecha de la factura                               |
| `number`        | Número de factura                                 |
| `amount`        | Monto total de la factura                         |
| `payments`      | Abonos aplicados                                  |
| `balance`       | Saldo pendiente                                   |
| `daysOverdue`   | Días vencidos calculados contra la fecha de corte |
| `agingCategory` | Categoría provisional de antigüedad               |

### Totales por cliente

Cada cliente contiene sus facturas y estos acumulados:

| Campo           | Descripción     |
| --------------- | --------------- |
| `totalAmount`   | Total facturado |
| `totalPayments` | Total de abonos |
| `totalBalance`  | Total pendiente |

### Respuesta de ejemplo

```json
{
  "report": "accounts-receivable-aging",
  "filters": {
    "startDate": "2026-01-01",
    "endDate": "2026-01-31"
  },
  "data": [
    {
      "customer": "ACME S.A.",
      "invoices": [
        {
          "date": "2025-12-15T00:00:00.000Z",
          "number": "FAC-1001",
          "amount": 113000,
          "payments": 30000,
          "balance": 83000,
          "daysOverdue": 17,
          "agingCategory": "al-dia"
        }
      ],
      "totalAmount": 113000,
      "totalPayments": 30000,
      "totalBalance": 83000
    }
  ]
}
```

### Regla provisional de antigüedad

```text
daysOverdue = max(0, fecha de corte - fecha de vencimiento)
```

Las categorías implementadas provisionalmente son:

- `al-dia`: de 0 a 30 días.
- `pendiente`: de 31 a 60 días.
- `vencido`: de 61 a 90 días.
- `fuera-de-rango`: más de 90 días.
- `sin-vencimiento`: no existe `DueDate`.

### Filtro provisional de facturas pendientes

Actualmente se consideran pendientes las facturas que cumplen:

```text
IsPaid = false
BalanceRemaining > 0
```

### Pendientes para hablar con el cliente

- Confirmar si el reporte debe filtrar únicamente facturas no pagadas y cuál es
  la regla oficial para determinarlo.
- Confirmar la fecha de corte: si debe recibirse como filtro independiente,
  utilizar `endDate` o tomar la fecha actual.
- Confirmar la fecha base para calcular vencimiento: `DueDate`, `TxnDate` u otra.
- Confirmar la fuente oficial de abonos: `AppliedAmount`, una tabla de pagos o
  una combinación de fuentes.
- Confirmar los nombres finales de las categorías, especialmente `al-dia`,
  `pendiente` y `vencido`.
- Confirmar qué hacer con facturas sin fecha de vencimiento y con facturas con
  más de 90 días.
- Confirmar si el monto debe incluir IVA y si `BalanceRemaining` ya representa
  el saldo oficial después de abonos.

## Strategy 6: Clientes sin ventas

### Identificador

```text
customers-without-sales
```

### Propósito

Identificar clientes que no tienen registros de ventas dentro de un período
seleccionado.

### Tablas internas

```text
Customer
Invoice
```

La relación principal se realiza mediante `Customer.Id` y `Invoice.CustomerId`.
Cuando no existe el identificador, la implementación utiliza el nombre como
respaldo (`Customer.FullName` y `Invoice.CustomerName`).

### Filtros

El reporte requiere un rango inclusivo de fechas:

```json
{
  "externalDbId": "6a892d05836908e566a2227a",
  "filters": {
    "startDate": "2026-01-01",
    "endDate": "2026-01-31"
  }
}
```

Solo se excluyen clientes que tengan al menos una factura dentro de ese rango.

### Campos de salida

| Campo              | Descripción                                                         |
| ------------------ | ------------------------------------------------------------------- |
| `alias`            | Alias enriquecido del cliente                                       |
| `customerName`     | Nombre completo del cliente (`FullName`)                            |
| `executive`        | Ejecutivo asociado, usando provisionalmente `Customer.SalesRepName` |
| `lastPurchaseDate` | Última compra anterior a `startDate`, o `null` si no existe         |

### Respuesta de ejemplo

```json
{
  "report": "customers-without-sales",
  "filters": {
    "startDate": "2026-01-01",
    "endDate": "2026-01-31"
  },
  "data": [
    {
      "alias": "ACME",
      "customerName": "ACME S.A.",
      "executive": "Laura Gómez",
      "lastPurchaseDate": "2025-11-18T00:00:00.000Z"
    },
    {
      "alias": null,
      "customerName": "Cliente Nuevo",
      "executive": null,
      "lastPurchaseDate": null
    }
  ]
}
```

### Regla de última compra

La Strategy busca la fecha máxima de `Invoice.TxnDate` anterior a `startDate`.
Si el cliente no tiene compras históricas, devuelve `lastPurchaseDate: null`.

### Pendientes para hablar con el cliente

- Confirmar la fuente oficial del ejecutivo: `Customer.SalesRepName`,
  `Invoice.SalesRepName`, un parámetro enriquecido u otra relación.
- Confirmar si la relación debe utilizar siempre `CustomerId` o si el nombre es
  un respaldo aceptable cuando falte el identificador.
- Definir el comportamiento y texto para clientes sin compras históricas.
- Confirmar si una factura anulada, pendiente o con monto cero cuenta como una
  venta para excluir al cliente del reporte.
- Confirmar si la fecha de última compra debe considerar todas las facturas o
  solo facturas válidas/pagadas.

## Strategy 7: Listado de artículos

### Identificador

```text
item-list
```

### Propósito

Mostrar información comercial y de disponibilidad de los artículos.

### Tabla interna

La tabla oficial es `ItemInventory` (Artículo de inventario). No se utiliza una
tabla llamada `Inventory` ni `ItemsInventory`.

### Filtros

Actualmente no hay filtros definidos:

```json
{
  "externalDbId": "6a892d05836908e566a2227a",
  "filters": {}
}
```

La Strategy conserva los filtros recibidos para permitir agregar filtros como
estado, familia, categoría, marca o proveedor posteriormente.

### Campos internos oficiales y salida

| Salida              | Campo interno      | Descripción                     |
| ------------------- | ------------------ | ------------------------------- |
| `code`              | `Name`             | Código del artículo             |
| `salesDescription`  | `SalesDesc`        | Descripción de venta            |
| `availableQuantity` | `QuantityOnHand`   | Cantidad disponible provisional |
| `price`             | `SalesPrice`       | Precio de venta                 |
| `suggestedPrice`    | `publicPrice`      | Precio sugerido provisional     |
| `iva`               | `SalesTaxCodeName` | Código o descripción de IVA     |

`publicPrice` es un parámetro enriquecido definido por `databi-sharedtypes` con
regla de población lógica. Si no existe en una fila, `suggestedPrice` se
devuelve como `null`.

### Respuesta de ejemplo

```json
{
  "report": "item-list",
  "filters": {},
  "data": [
    {
      "code": "ART-001",
      "salesDescription": "Bicicleta de montaña",
      "availableQuantity": 12,
      "price": 350000,
      "suggestedPrice": 400000,
      "iva": "IVA 13%"
    }
  ]
}
```

### Reglas y pendientes para hablar con el cliente

- Confirmar cómo se calcula `availableQuantity`: si corresponde únicamente a
  `QuantityOnHand`, o si debe considerar pedidos, reservas u otros campos como
  `QuantityOnOrder` y `QuantityOnSalesOrder`.
- Confirmar si `suggestedPrice` corresponde a `publicPrice`.
- Confirmar si `publicPrice` debe calcularse mediante una regla específica y qué
  hacer cuando no exista.
- Confirmar si `iva` debe mostrar `SalesTaxCodeName`, una tasa numérica como
  `VATRate` o ambos valores.
- Confirmar si `price` debe incluir IVA o representar el precio neto.

## Strategy 8: Listado de artículos y costos

### Identificador

```text
item-costs
```

### Propósito

Mostrar las existencias y la valoración económica de cada artículo.

### Tabla interna

```text
ItemInventory
```

Es la tabla oficial de artículos de inventario definida en
`databi-sharedtypes`.

### Filtros

Actualmente no hay filtros definidos:

```json
{
  "externalDbId": "6a892d05836908e566a2227a",
  "filters": {}
}
```

La Strategy conserva los filtros recibidos para permitir filtros futuros, por
ejemplo estado, familia, categoría o proveedor.

### Campos de salida

| Campo               | Campo interno actual | Descripción                     |
| ------------------- | -------------------- | ------------------------------- |
| `code`              | `Name`               | Código del artículo             |
| `salesDescription`  | `SalesDesc`          | Descripción de venta            |
| `availableQuantity` | `QuantityOnHand`     | Cantidad disponible provisional |
| `cost`              | `PurchaseCost`       | Costo usado provisionalmente    |
| `inventoryValue`    | Calculado            | Valor económico del inventario  |

### Respuesta de ejemplo

```json
{
  "report": "item-costs",
  "filters": {},
  "data": [
    {
      "code": "ART-001",
      "salesDescription": "Bicicleta de montaña",
      "availableQuantity": 12,
      "cost": 250000,
      "inventoryValue": 3000000
    }
  ]
}
```

### Regla de valoración

La implementación actual calcula:

```text
inventoryValue = availableQuantity * cost
```

Provisionalmente:

```text
availableQuantity = QuantityOnHand
cost = PurchaseCost
```

### Pendientes para hablar con el cliente

- Definir qué campo representa oficialmente el costo: `PurchaseCost`,
  `AverageCost`, otro campo o un costo calculado.
- Confirmar si `TotalValue` debe utilizarse como valor oficial o si siempre debe
  calcularse como cantidad por costo.
- Confirmar cómo se calcula la cantidad disponible si deben considerarse
  `QuantityOnOrder`, `QuantityOnSalesOrder`, reservas u otros movimientos.
- Confirmar cómo tratar artículos sin costo o con existencias negativas.

## Strategy 9: Artículos sin ventas

### Identificador

```text
items-without-sales
```

### Propósito

Identificar artículos que no tienen registros de venta dentro de un período
seleccionado.

### Tablas internas

```text
ItemInventory
InvoiceLineItem
Invoice
```

`ItemInventory` contiene el listado completo de artículos. `InvoiceLineItem`
relaciona cada artículo con una factura mediante `ItemId` y `InvoiceId`, y
`Invoice.TxnDate` aporta la fecha de la venta. Cuando falta `ItemId`, se utiliza
`ItemName` como respaldo.

### Filtros

El reporte requiere un rango inclusivo de fechas:

```json
{
  "externalDbId": "6a892d05836908e566a2227a",
  "filters": {
    "startDate": "2026-01-01",
    "endDate": "2026-01-31"
  }
}
```

Se excluyen los artículos que tengan al menos una línea de factura vinculada a
una factura dentro del período.

### Campos de salida

| Campo          | Campo interno             | Descripción                      |
| -------------- | ------------------------- | -------------------------------- |
| `code`         | `ItemInventory.Name`      | Código del artículo              |
| `description`  | `ItemInventory.SalesDesc` | Descripción de venta             |
| `lastSaleDate` | `Invoice.TxnDate`         | Última venta anterior al período |

### Respuesta de ejemplo

```json
{
  "report": "items-without-sales",
  "filters": {
    "startDate": "2026-01-01",
    "endDate": "2026-01-31"
  },
  "data": [
    {
      "code": "ART-001",
      "description": "Bicicleta de montaña",
      "lastSaleDate": "2025-11-18T00:00:00.000Z"
    },
    {
      "code": "ART-002",
      "description": "Casco deportivo",
      "lastSaleDate": null
    }
  ]
}
```

### Regla de última venta

La Strategy busca la fecha máxima de `Invoice.TxnDate` anterior a `startDate`.
Si el artículo no tiene ventas históricas, devuelve `lastSaleDate: null`.

La implementación actual considera únicamente ventas registradas en facturas.
La fecha de compra requeriría incorporar `PurchaseOrderLineItem` y
`PurchaseOrder`, si el cliente confirma que debe mezclarse con la última venta.

### Pendientes para hablar con el cliente

- Definir el comportamiento final para artículos sin ventas históricas: devolver
  `null`, mostrar un texto o excluirlos.
- Confirmar si una línea de factura anulada, pendiente o con cantidad cero cuenta
  como venta.
- Confirmar si la fecha de salida debe ser únicamente última venta o la última
  operación entre venta y compra.
- Si se requiere venta o compra, confirmar las tablas y reglas de compras,
  incluyendo `PurchaseOrder` y `PurchaseOrderLineItem`.
- Confirmar si la relación debe exigir siempre `ItemId` o permitir el respaldo
  por nombre.

## Errores esperados

### Reporte inexistente

```http
POST /reports/unknown/run
```

```json
{
  "error": "Reporte no encontrado"
}
```

### Fecha inválida o faltante

La Strategy valida que ambas fechas tengan formato `DD-MM-AAAA`. Una fecha faltante
también se considera inválida y responde con un error de formato. La validación
actual de fecha responde errores de formato o rango, por ejemplo:

```json
{
  "error": "startDate debe ser menor o igual que endDate"
}
```

### Conexión inexistente

```json
{
  "error": "Conexión externa de reportes no encontrada"
}
```

### Usuario sin acceso

```json
{
  "error": "No tienes acceso a esta compañía"
}
```

## Estructura de archivos

```text
reports/
  reportTypes.ts
  reportRegistry.ts
  REPORTS.md
  CLIENT_QUESTIONS.md
  REPORT_EXAMPLES.md
  strategies/
    invoiceReportStrategy.ts
    totalBillingReportStrategy.ts
    billingPaymentsByCustomerReportStrategy.ts
    customerListReportStrategy.ts
    accountsReceivableAgingReportStrategy.ts
    customersWithoutSalesReportStrategy.ts
    itemListReportStrategy.ts
    itemCostsReportStrategy.ts
    itemsWithoutSalesReportStrategy.ts
tests/
  reportRegistry.test.ts
```

### Contrato de una Strategy

Cada Strategy implementa:

```ts
interface ReportStrategy<TFilters, TRow, TSummary = unknown> {
  readonly definition: ReportDefinition;
  validateFilters(filters: Record<string, unknown>, lang?: string): TFilters;
  execute(
    filters: TFilters,
    context: ReportContext
  ): Promise<ReportExecutionResult<TRow, TSummary>>;
}
```

La Strategy es responsable de:

- Validar sus filtros.
- Obtener la tabla que necesita.
- Crear u obtener el modelo dinámico.
- Ejecutar su pipeline.
- Transformar los documentos al contrato de salida.

El controlador y el servicio no necesitan conocer la consulta interna del reporte.

## Agregar un nuevo reporte

Para agregar otro reporte:

1. Crear una Strategy nueva en `reports/strategies/`.
2. Definir sus filtros, filas y resumen.
3. Implementar `validateFilters`.
4. Implementar `execute`.
5. Registrar la Strategy en `reports/reportRegistry.ts`.
6. Agregar pruebas de catálogo y filtros.

El endpoint no cambia:

```http
POST /reports/nueva-clave/run
```

## Validación actual

Comandos ejecutados durante esta etapa:

```bash
npm run typecheck
npm test
```

La suite actual cubre:

- Catálogo de reportes.
- Resolución de `invoices`.
- Resolución de `total-billing`.
- Reporte inexistente.
- Rangos de fechas inválidos.

## Pendientes conocidos

La lista consolidada de decisiones pendientes, supuestos provisionales y
validaciones por reporte está en [CLIENT_QUESTIONS.md](CLIENT_QUESTIONS.md).

Cada decisión confirmada con el cliente debe actualizarse en ese archivo y en la
sección correspondiente de este documento cuando cambie el contrato o una regla
de negocio.


### Semántica monetaria, ventas netas y ayuda de cálculo

El algoritmo vigente y su contraste con QuickBooks Desktop se documentan en [CLIENT_QUESTIONS.md](./CLIENT_QUESTIONS.md#algoritmo-y-contraste-con-quickbooks-desktop-16-de-noviembre-de-2026). Por defecto, ventas netas suma facturas y recibos de venta y resta notas de crédito con IVA; no representa automáticamente ventas sin impuestos. El subtotal global sin IVA corresponde a una medida del reporte de ventas, usando el subtotal de los tres tipos. No se cambiaron fórmulas persistidas. La valoración CRC se realiza por documento antes de agrupar y conserva motivos de parcialidad.

La ayuda de encabezado muestra fórmulas con nombres de operandos resueltos desde el catálogo actual; usa description como metadato opcional neutral y textos del catálogo español. Moneda no lleva ayuda y el listado de clientes no ofrece consolidado CRC. AppliedAmount en antigüedad puede incluir pagos y créditos aplicados; no implica efectivo recibido en el período ni saldo histórico reconstruido.

#### Contrato del consolidado aproximado

`ReportHomeCurrencyValues.values` transporta importes CRC como cadenas decimales; `reasons` indica por medida si se excluyeron importes no recuperables. Un valor numérico acompañado de motivo es una suma parcial, no una estimación de los documentos excluidos. `null` significa que no hubo ningún importe recuperable para esa medida; un cero válido puede participar en una suma parcial y no elimina su motivo.

En Facturación total, `subtotal` representa la suma configurada de facturas (con IVA por defecto), `iva` representa las notas de crédito emitidas y `total` representa facturas menos notas. La clave `iva` de este reporte no es una columna de impuesto. Cada tipo de documento se convierte con sus propios datos antes de agregar; el consolidado no convierte el neto USD con una tasa global ni usa el saldo disponible de la nota.

El parcial aditivo resta todas las notas recuperables, aunque otras notas no puedan convertirse. Si ninguna nota extranjera es recuperable y las notas locales suman cero, el total aproximado coincide con el subtotal: es correcto para el subconjunto recuperado, pero no es el neto completo. El cero en notas significa «cero recuperado», no «no existen notas»; los motivos de notas y total deben conservarse y la fila se identifica como «Total consolidado en CRC (aproximado)».

Ejemplo comprobado: facturas CRC 100 y USD 20 a 500 producen CRC 10.100. Una nota USD 5 sin tasa deja el total aproximado en CRC 10.100. Al agregar otra nota USD 2 a 510, las notas recuperables suman CRC 1.020 y el total aproximado baja a CRC 9.080. Al recuperar la tasa 530 de la primera nota, las notas suman CRC 3.670 y el total completo es CRC 6.430. Los originales USD no cambian al recuperar la conversión.

El catálogo propuesto de CreditMemo incluye ExchangeRate y deja de proponer TotalAmountInHomeCurrency, que el conector ya omite. Las conexiones existentes requieren configurar y sincronizar la tasa por el flujo habitual; este cambio no modifica datos persistidos ni demuestra el esquema real de Skyvia.
