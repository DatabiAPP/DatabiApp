# Relaciones técnicas de QuickBooks Desktop

## Propósito

Este documento describe las relaciones lógicas entre las tablas de QuickBooks
Desktop configuradas en `defaultTablesByExternalDb.ts`. Sirve como referencia
para diseñar consultas, reportes, índices y futuras validaciones de integridad.

## Modelo de almacenamiento actual

Las tablas de QuickBooks se sincronizan como colecciones dinámicas dentro de la
base de datos del tenant. El nombre físico sigue el patrón:

```text
<tabla_sanitizada>_<externalDbId>
```

Ejemplos:

```text
Invoice_65f...
Customer_65f...
InvoiceLineItem_65f...
```

MongoDB no aplica Foreign Keys entre estas colecciones. Las relaciones son
referencias lógicas basadas en campos `Id` y campos `*Id`.

Cada tabla usa normalmente `Id` como llave lógica (`isKey: true`). Los campos
`*Name` son valores desnormalizados para facilitar lectura y reportes, pero el
campo `*Id` debe considerarse la referencia principal.

## Convención de cardinalidad

| Cardinalidad | Significado |
|---|---|
| `many-to-one` | Muchos documentos de la tabla origen apuntan a un documento destino |
| `one-to-many` | Una entidad destino puede tener muchos documentos origen |
| `self-reference` | La tabla referencia otra fila de sí misma |
| `polymorphic` | El destino depende de otro campo o del tipo de transacción |

## Relaciones principales

### Catálogos y entidades

| Tabla origen | Campo | Tabla destino | Campo destino | Cardinalidad |
|---|---|---|---|---|
| `Customer` | `ParentId` | `Customer` | `Id` | self-reference |
| `Customer` | `ClassId` | `Class` | `Id` | many-to-one |
| `Customer` | `CustomerTypeId` | `CustomerType` | `Id` | many-to-one |
| `Customer` | `TermsId` | `Terms` | `Id` | many-to-one |
| `Customer` | `SalesRepId` | `SalesRep` | `Id` | many-to-one |
| `Customer` | `CurrencyId` | `Currency` | `Id` | many-to-one |
| `Vendor` | `ClassId` | `Class` | `Id` | many-to-one |
| `Vendor` | `VendorTypeId` | `VendorType` | `Id` | many-to-one |
| `Vendor` | `TermsId` | `Terms` | `Id` | many-to-one |
| `Vendor` | `CurrencyId` | `Currency` | `Id` | many-to-one |
| `ItemInventory` | `ParentId` | `ItemInventory` | `Id` | self-reference |
| `ItemInventory` | `ClassId` | `Class` | `Id` | many-to-one |
| `ItemInventory` | `SalesTaxCodeId` | `SalesTaxCode` | `Id` | many-to-one |
| `ItemInventory` | `IncomeAccountId` | `Account` | `Id` | many-to-one |
| `ItemInventory` | `PurchaseTaxCodeId` | `SalesTaxCode` | `Id` | many-to-one |
| `ItemInventory` | `COGSAccountId` | `Account` | `Id` | many-to-one |
| `ItemInventory` | `PrefVendorId` | `Vendor` | `Id` | many-to-one |
| `ItemInventory` | `AssetAccountId` | `Account` | `Id` | many-to-one |
| `Account` | `ParentId` | `Account` | `Id` | self-reference |
| `Account` | `SalesTaxCodeId` | `SalesTaxCode` | `Id` | many-to-one |
| `Account` | `CurrencyId` | `Currency` | `Id` | many-to-one |

### Documentos de ventas

| Tabla origen | Campo | Tabla destino | Campo destino |
|---|---|---|---|
| `Invoice` | `CustomerId` | `Customer` | `Id` |
| `Invoice` | `ClassId` | `Class` | `Id` |
| `Invoice` | `ARAccountId` | `Account` | `Id` |
| `Invoice` | `TemplateId` | `Template` | `Id` |
| `Invoice` | `TermsId` | `Terms` | `Id` |
| `Invoice` | `SalesRepId` | `SalesRep` | `Id` |
| `Invoice` | `ItemSalesTaxId` | `SalesTaxCode` | `Id` |
| `Invoice` | `CurrencyId` | `Currency` | `Id` |
| `Invoice` | `CustomerMsgId` | `CustomerMsg` | `Id` |
| `Invoice` | `CustomerSalesTaxCodeId` | `SalesTaxCode` | `Id` |
| `InvoiceLineItem` | `InvoiceId` | `Invoice` | `Id` |
| `InvoiceLineItem` | `ItemId` | `ItemInventory` | `Id` |
| `InvoiceLineItem` | `ItemGroupId` | `ItemInventory` | `Id` |
| `InvoiceLineItem` | `ClassId` | `Class` | `Id` |
| `InvoiceLineItem` | `InventorySiteId` | `InventorySite` | `Id` |
| `InvoiceLineItem` | `SalesTaxCodeId` | `SalesTaxCode` | `Id` |

Las mismas reglas se aplican a `Estimate`, `SalesOrder` y `SalesReceipt` con
sus respectivas tablas de líneas:

```text
EstimateLineItem.EstimateId       -> Estimate.Id
SalesOrderLineItem.SalesOrderId  -> SalesOrder.Id
SalesReceiptLineItem.SalesReceiptId -> SalesReceipt.Id
```

### Compras y proveedores

| Tabla origen | Campo | Tabla destino | Campo destino |
|---|---|---|---|
| `Bill` | `VendorId` | `Vendor` | `Id` |
| `Bill` | `APAccountId` | `Account` | `Id` |
| `Bill` | `TermsId` | `Terms` | `Id` |
| `Bill` | `CurrencyId` | `Currency` | `Id` |
| `Bill` | `SalesTaxCodeId` | `SalesTaxCode` | `Id` |
| `BillExpenseLine` | `BillId` | `Bill` | `Id` |
| `BillExpenseLine` | `AccountId` | `Account` | `Id` |
| `BillExpenseLine` | `CustomerId` | `Customer` | `Id` |
| `BillExpenseLine` | `ClassId` | `Class` | `Id` |
| `BillLineItem` | `BillId` | `Bill` | `Id` |
| `BillLineItem` | `ItemId` | `ItemInventory` | `Id` |
| `BillLineItem` | `CustomerId` | `Customer` | `Id` |
| `BillLineItem` | `ClassId` | `Class` | `Id` |

## Tablas de líneas

Las tablas de líneas representan una relación `one-to-many` desde el documento
principal:

```text
Invoice       1 ─── N InvoiceLineItem
Bill          1 ─── N BillLineItem
Bill          1 ─── N BillExpenseLine
Estimate      1 ─── N EstimateLineItem
SalesOrder    1 ─── N SalesOrderLineItem
SalesReceipt  1 ─── N SalesReceiptLineItem
BuildAssembly 1 ─── N BuildAssemblyLineItem
```

Una línea puede agregar referencias adicionales a cliente, artículo, cuenta,
clase, sitio de inventario y código de impuesto.

## Relaciones pendientes de catálogo

Los siguientes campos parecen ser referencias válidas de QuickBooks, pero las
tablas destino todavía no están incluidas en el catálogo predeterminado:

| Campo | Destino esperado | Situación |
|---|---|---|
| `CustomerTypeId` | `CustomerType` | Tabla no configurada |
| `VendorTypeId` | `VendorType` | Tabla no configurada |
| `UnitOfMeasureSetId` | `UnitOfMeasureSet` | Tabla no configurada |
| `ShipMethodId` | `ShipMethod` | Tabla no configurada |
| `PaymentMethodId` | `PaymentMethod` | Tabla no configurada |
| `CustomerMsgId` | `CustomerMsg` | Tabla no configurada |
| `ItemGroupId` | Grupo de artículos | Confirmar entidad QuickBooks |
| `InventorySiteLocationId` | Ubicación de sitio | Puede ser entidad hija de `InventorySite` |

Estas relaciones deben marcarse como pendientes y no usarse en un `$lookup`
automático hasta confirmar que la fuente sincroniza la tabla destino.

## Relación polimórfica

`Transaction.EntityId` y `Transaction.EntityName` no tienen un único destino.
El destino depende del tipo de entidad o transacción. No debe modelarse como
una Foreign Key estática; requiere una estrategia por tipo:

```text
Transaction.EntityId -> Customer.Id
Transaction.EntityId -> Vendor.Id
Transaction.EntityId -> Employee.Id
Transaction.EntityId -> OtherName.Id
```

## Recomendación de metadata futura

El contrato de `ITable` podría incorporar relaciones explícitas:

```ts
export interface ITableRelation {
  field: string;
  referencesTable: string;
  referencesField: string;
  cardinality: 'many-to-one' | 'one-to-one';
  optional?: boolean;
}
```

```ts
export interface ITable {
  name: string;
  params?: IParam[];
  relations?: ITableRelation[];
}
```

La metadata debe vivir junto con la definición de las tablas, no deducirse
únicamente por nombres, porque existen referencias ambiguas y tablas destino
que todavía no están configuradas.

## Recomendaciones de implementación en el servidor

1. Crear índices sobre `Id` y campos de relación.
2. Crear un helper para generar `$lookup` usando el nombre dinámico de la
   colección y el `externalDbId`.
3. Validar relaciones antes de permitir un reporte que dependa de ellas.
4. Crear un diagnóstico de registros huérfanos.
5. Mantener `*Name` como snapshot de lectura, pero usar `*Id` para unir datos.
6. No convertir las referencias lógicas en `ObjectId`: los IDs de QuickBooks
   son identificadores externos y normalmente son strings.
7. Mantener las relaciones opcionales, porque QuickBooks permite documentos
   incompletos, eliminados o referencias a catálogos no sincronizados.

## Ejemplos de consultas futuras

### Facturas con cliente

```js
{
  $lookup: {
    from: "Customer_<externalDbId>",
    localField: "CustomerId",
    foreignField: "Id",
    as: "customer"
  }
}
```

### Líneas de factura con artículo

```js
{
  $lookup: {
    from: "ItemInventory_<externalDbId>",
    localField: "ItemId",
    foreignField: "Id",
    as: "item"
  }
}
```

### Detección de líneas huérfanas

Una línea es potencialmente huérfana cuando `InvoiceId` no encuentra un
`Invoice.Id` correspondiente. El diagnóstico debe distinguir entre:

- Documento nunca sincronizado.
- Documento eliminado en QuickBooks.
- Error de sincronización.
- Diferencia de compañía o `externalDbId`.

## Limitaciones

Este documento describe relaciones lógicas basadas en el catálogo actual. No
implica que MongoDB las valide automáticamente ni que todas las tablas destino
estén disponibles en cada compañía de QuickBooks.
