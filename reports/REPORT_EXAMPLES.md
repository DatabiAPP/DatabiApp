# Ejemplos de reportes

Estos ejemplos usan datos ficticios y sirven para mostrar el contrato esperado al cliente. Las respuestas reales dependen de la conexión externa, sus tablas configuradas y los datos sincronizados.

## Cómo ejecutar cualquier reporte

1. Obtener las Strategies disponibles:

```http
GET /reports
Cookie: databi_session=...
```

2. Usar la clave pública (`key`) del catálogo:

```http
POST /reports/{reportKey}/run
Content-Type: application/json
Cookie: databi_session=...
```

3. Enviar la conexión y los filtros:

```json
{
  "externalDbId": "6a892d05836908e566a2227a",
  "filters": {}
}
```

Para reportes con fechas, `filters` debe contener `startDate` y `endDate` en formato `YYYY-MM-DD`.

## 1. Facturación agrupada

### Llamada

```http
POST /reports/invoices/run
```

```json
{
  "externalDbId": "6a892d05836908e566a2227a",
  "filters": {
    "startDate": "2026-01-01",
    "endDate": "2026-01-31"
  }
}
```

### Respuesta ficticia

```json
{
  "report": "invoices",
  "filters": {
    "startDate": "2026-01-01",
    "endDate": "2026-01-31"
  },
  "data": [
    {
      "customerName": "ACME S.A.",
      "subtotal": 125000,
      "iva": 16250,
      "total": 141250
    }
  ]
}
```

## 2. Facturación total

### Llamada

```http
POST /reports/total-billing/run
```

```json
{
  "externalDbId": "6a892d05836908e566a2227a",
  "filters": {
    "startDate": "2026-01-01",
    "endDate": "2026-01-31"
  }
}
```

### Respuesta ficticia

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
      "customer": "ACME S.A.",
      "subtotal": 100000,
      "iva": 13000,
      "total": 113000
    }
  ]
}
```

## 3. Análisis de facturación y pagos por cliente

### Llamada

```http
POST /reports/billing-payments-by-customer/run
```

```json
{
  "externalDbId": "6a892d05836908e566a2227a",
  "filters": {
    "startDate": "2026-01-01",
    "endDate": "2026-01-31"
  }
}
```

### Respuesta ficticia

```json
{
  "report": "billing-payments-by-customer",
  "filters": {
    "startDate": "2026-01-01",
    "endDate": "2026-01-31"
  },
  "data": [
    {
      "customer": "ACME S.A.",
      "totalBilling": 141250,
      "paymentsReceived": 100000,
      "paymentRelationPercentage": 70.796460177
    }
  ]
}
```

## 4. Listado de clientes

### Llamada

```http
POST /reports/customer-list/run
```

```json
{
  "externalDbId": "6a892d05836908e566a2227a",
  "filters": {}
}
```

### Respuesta ficticia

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

## 5. Antigüedad de cuentas por cobrar

### Llamada

```http
POST /reports/accounts-receivable-aging/run
```

```json
{
  "externalDbId": "6a892d05836908e566a2227a",
  "filters": {
    "startDate": "2026-01-01",
    "endDate": "2026-01-31"
  }
}
```

### Respuesta ficticia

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

## 6. Clientes sin ventas

### Llamada

```http
POST /reports/customers-without-sales/run
```

```json
{
  "externalDbId": "6a892d05836908e566a2227a",
  "filters": {
    "startDate": "2026-01-01",
    "endDate": "2026-01-31"
  }
}
```

### Respuesta ficticia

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

## 7. Listado de artículos

### Llamada

```http
POST /reports/item-list/run
```

```json
{
  "externalDbId": "6a892d05836908e566a2227a",
  "filters": {}
}
```

### Respuesta ficticia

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

## 8. Listado de artículos y costos

### Llamada

```http
POST /reports/item-costs/run
```

```json
{
  "externalDbId": "6a892d05836908e566a2227a",
  "filters": {}
}
```

### Respuesta ficticia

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

## 9. Artículos sin ventas

### Llamada

```http
POST /reports/items-without-sales/run
```

```json
{
  "externalDbId": "6a892d05836908e566a2227a",
  "filters": {
    "startDate": "2026-01-01",
    "endDate": "2026-01-31"
  }
}
```

### Respuesta ficticia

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

## Nota para la demostración

Estos son ejemplos de contrato, no resultados extraídos de una base externa real. Para obtener resultados reales se necesita una sesión válida, un `externalDbId` autorizado y datos sincronizados en las tablas requeridas por cada Strategy.
