# Inventario T00: Clientes y Productos

## 1. Estado del inventario

**Fecha:** 2026-11-18  
**Tarea:** T00 — Cerrar decisiones y crear inventario de datos  
**Estado:** inventario estático completado; validación contra catálogo real de `dev`
pendiente.

Este documento describe lo que puede verificarse desde el código y separa los datos
que todavía deben confirmarse contra una conexión real de `dev`. No ejecuta
migraciones, no modifica colecciones de tenants y no convierte parámetros.

## 2. Fuente de verdad y límites actuales

### 2.1 Orígenes soportados

El enum `TypeOfOriginEnum` de
[`externalDb.ts`](../../databi-sharedtypes/src/externalDb.ts) solo contiene:

| Código | Nombre técnico       | Nombre de negocio  | Estado    |
| -----: | -------------------- | ------------------ | --------- |
|    `0` | `quickbooks_desktop` | QuickBooks Desktop | Soportado |

Por lo tanto, no es correcto crear una matriz para “todos los orígenes” sin inventar
conectores que el proyecto todavía no tiene.

### 2.2 Tablas funcionales

| Concepto del requerimiento | Tabla externa   | Alias actual           | Catálogo estático |
| -------------------------- | --------------- | ---------------------- | ----------------- |
| Clientes                   | `Customer`      | Cliente                | Definida          |
| Productos                  | `ItemInventory` | Artículo de inventario | Definida          |

La fuente estática es
[`defaultTablesByExternalDb.ts`](../../databi-sharedtypes/src/defaultTablesByExternalDb.ts).
Los alias de campos y parámetros están en
[`tableAliases.ts`](../../databi-sharedtypes/src/tableAliases.ts).

### 2.3 Persistencia real

La implementación usa tres niveles:

1. `ExternalDb.tables[].params`: campos físicos recibidos desde QuickBooks.
2. `VirtualParam`: parámetros analíticos configurados por empresa, fuente y tabla.
3. Colecciones dinámicas en la base de datos del tenant: valores de campos físicos y
   virtuales por fila.

La lectura y edición de parámetros virtuales pasan por
[`virtualParamService.ts`](../services/virtualParamService.ts). El modelo
[`virtualParamModel.ts`](../models/virtualParamModel.ts) guarda la configuración
central, pero no contiene los valores de cada cliente o producto.

## 3. Inventario de campos físicos

Los campos físicos son datos sincronizados desde QuickBooks. Por defecto deben
considerarse **solo lectura en DATABI** hasta que se decida si una edición debe:

- actualizar QuickBooks;
- persistir un override local;
- o ser rechazada y derivada al sistema de origen.

### 3.1 `Customer`

Fuente: `defaultTablesByExternalDb.ts`, entrada `Customer`.

| Campo técnico      | Tipo      | Clave | Visible por defecto | Configuración/solo lectura |
| ------------------ | --------- | ----: | ------------------: | -------------------------- |
| `Id`               | `string`  |    Sí |                  Sí | Físico                     |
| `TimeCreated`      | `date`    |    No |                  No | Físico                     |
| `TimeModified`     | `date`    |    No |                  No | Físico/sincronización      |
| `EditSequence`     | `string`  |    No |                  No | Físico/sincronización      |
| `Name`             | `string`  |    No |                  Sí | Físico                     |
| `FullName`         | `string`  |    No |                  Sí | Físico                     |
| `IsActive`         | `boolean` |    No |                  Sí | Físico                     |
| `ClassId`          | `string`  |    No |                  No | Configuración              |
| `ClassName`        | `string`  |    No |                  No | Configuración              |
| `ParentId`         | `string`  |    No |                  No | Configuración              |
| `ParentName`       | `string`  |    No |                  No | Configuración              |
| `Sublevel`         | `number`  |    No |                  No | Físico                     |
| `CompanyName`      | `string`  |    No |                  No | Configuración              |
| `FirstName`        | `string`  |    No |                  No | Configuración              |
| `LastName`         | `string`  |    No |                  No | Configuración              |
| `BillAddr1`        | `string`  |    No |                  No | Configuración              |
| `BillCity`         | `string`  |    No |                  No | Configuración              |
| `BillState`        | `string`  |    No |                  No | Configuración              |
| `BillPostalCode`   | `string`  |    No |                  No | Configuración              |
| `BillCountry`      | `string`  |    No |                  No | Configuración              |
| `Phone`            | `string`  |    No |                  Sí | Físico                     |
| `Email`            | `string`  |    No |                  Sí | Físico                     |
| `CustomerTypeId`   | `string`  |    No |                  No | Configuración              |
| `CustomerTypeName` | `string`  |    No |                  No | Físico                     |
| `TermsId`          | `string`  |    No |                  No | Configuración              |
| `TermsName`        | `string`  |    No |                  No | Físico                     |
| `SalesRepId`       | `string`  |    No |                  No | Configuración              |
| `SalesRepName`     | `string`  |    No |                  No | Físico                     |
| `Balance`          | `number`  |    No |                  No | Físico                     |
| `TotalBalance`     | `number`  |    No |                  No | Configuración              |
| `CreditLimit`      | `number`  |    No |                  No | Físico                     |
| `CurrencyId`       | `string`  |    No |                  No | Configuración              |
| `CurrencyName`     | `string`  |    No |                  Sí | Físico                     |

### 3.2 `ItemInventory`

Fuente: `defaultTablesByExternalDb.ts`, entrada `ItemInventory`.

| Campo técnico            | Tipo      | Clave | Visible por defecto | Configuración/solo lectura |
| ------------------------ | --------- | ----: | ------------------: | -------------------------- |
| `Id`                     | `string`  |    Sí |                  Sí | Físico                     |
| `TimeCreated`            | `date`    |    No |                  No | Físico                     |
| `TimeModified`           | `date`    |    No |                  No | Físico/sincronización      |
| `EditSequence`           | `string`  |    No |                  No | Físico/sincronización      |
| `Name`                   | `string`  |    No |                  Sí | Físico                     |
| `FullName`               | `string`  |    No |                  No | Físico                     |
| `BarCode`                | `string`  |    No |                  No | Configuración              |
| `IsActive`               | `boolean` |    No |                  No | Físico                     |
| `ClassId`                | `string`  |    No |                  No | Configuración              |
| `ClassName`              | `string`  |    No |                  No | Configuración              |
| `ParentId`               | `string`  |    No |                  No | Configuración              |
| `ParentName`             | `string`  |    No |                  No | Configuración              |
| `Sublevel`               | `number`  |    No |                  No | Físico                     |
| `ManufacturerPartNumber` | `string`  |    No |                  No | Configuración              |
| `UnitOfMeasureSetId`     | `string`  |    No |                  No | Configuración              |
| `UnitOfMeasureSetName`   | `string`  |    No |                  No | Físico                     |
| `IsTaxIncluded`          | `boolean` |    No |                  No | Configuración              |
| `SalesTaxCodeId`         | `string`  |    No |                  No | Configuración              |
| `SalesTaxCodeName`       | `string`  |    No |                  No | Físico                     |
| `SalesDesc`              | `string`  |    No |                  Sí | Físico                     |
| `SalesPrice`             | `number`  |    No |                  Sí | Físico                     |
| `IncomeAccountId`        | `string`  |    No |                  No | Configuración              |
| `IncomeAccountName`      | `string`  |    No |                  No | Físico                     |
| `PurchaseDesc`           | `string`  |    No |                  No | Físico                     |
| `PurchaseCost`           | `number`  |    No |                  No | Físico                     |
| `PurchaseTaxCodeId`      | `string`  |    No |                  No | Configuración              |
| `PurchaseTaxCodeName`    | `string`  |    No |                  No | Físico                     |
| `COGSAccountId`          | `string`  |    No |                  No | Configuración              |
| `COGSAccountName`        | `string`  |    No |                  No | Físico                     |
| `PrefVendorId`           | `string`  |    No |                  No | Configuración              |
| `PrefVendorName`         | `string`  |    No |                  No | Físico                     |
| `AssetAccountId`         | `string`  |    No |                  No | Configuración              |
| `AssetAccountName`       | `string`  |    No |                  No | Físico                     |
| `ReorderPoint`           | `number`  |    No |                  No | Físico                     |
| `QuantityOnHand`         | `number`  |    No |                  Sí | Físico                     |
| `TotalValue`             | `number`  |    No |                  No | Físico                     |
| `InventoryDate`          | `date`    |    No |                  No | Configuración              |
| `AverageCost`            | `number`  |    No |                  No | Físico                     |
| `QuantityOnOrder`        | `number`  |    No |                  No | Físico                     |
| `QuantityOnSalesOrder`   | `number`  |    No |                  No | Físico                     |

## 4. Inventario de parámetros virtuales actuales

La siguiente tabla refleja el catálogo estático `defaultParams`. El tipo indicado es
el tipo actual en código, no una propuesta de migración.

### 4.1 Parámetros de `Customer`

| Nombre técnico   | Etiqueta actual                    | Tipo actual   | Población | Categorías actuales       | Reportable actual           |
| ---------------- | ---------------------------------- | ------------- | --------- | ------------------------- | --------------------------- |
| `personalIdType` | Tipo de Identificación del Cliente | `category`    | Excel     | `A`, `B`, `C`             | Sí                          |
| `personalId`     | Identificación del Cliente         | `text`        | Excel     | —                         | Sí                          |
| `personalEmail`  | Correo de Empresa                  | `text`        | Excel     | —                         | Sí                          |
| `country`        | País                               | `category`    | Excel     | `CR`                      | Sí                          |
| `location`       | Localización                       | `geolocation` | Excel     | Provincia/cantón/distrito | Sí                          |
| `postalCode`     | Código Postal                      | `text`        | Excel     | —                         | Sí                          |
| `alias`          | Alias                              | `text`        | Excel     | —                         | Sí                          |
| `economicGroup`  | Grupo Económico                    | `text`        | Excel     | —                         | Sí                          |
| `clientType`     | Tipo de Cliente                    | `text`        | Excel     | —                         | Sí                          |
| `customerType`   | Tipo de Cliente                    | `category`    | Excel     | No definidas              | Sí                          |
| `geoZone`        | Zona geográfica                    | `text`        | Excel     | —                         | Sí                          |
| `segment`        | Segmento                           | `text`        | Excel     | —                         | Sí                          |
| `zone`           | Zona                               | `text`        | Excel     | —                         | Sí                          |
| `route`          | Ruta                               | `text`        | Excel     | —                         | Sí                          |
| `category`       | Categoría                          | `text`        | Excel     | —                         | Sí                          |
| `executive`      | Ejecutivo                          | `text`        | Excel     | —                         | Sí                          |
| `activeAnalysis` | Activo Análisis                    | `text`        | Excel     | —                         | Sí                          |
| `contact`        | Contacto                           | `text`        | Excel     | —                         | No: excluido de reportables |
| `observations`   | Observaciones                      | `text`        | Excel     | —                         | No: excluido de reportables |

La exclusión de `contact` y `observations` proviene de
[`getReportableParamNames`](../../databi-sharedtypes/src/generalInfoSchema.ts).

### 4.2 Parámetros de `ItemInventory`

| Nombre técnico   | Etiqueta actual    | Tipo actual          | Población    | Expresión                               | Reportable actual |
| ---------------- | ------------------ | -------------------- | ------------ | --------------------------------------- | ----------------- |
| `businessLine`   | Línea de negocio   | `text`               | Excel        | —                                       | Sí                |
| `family`         | Familia            | `text`               | Excel        | —                                       | Sí                |
| `category`       | Categoría          | `text`               | Excel        | —                                       | Sí                |
| `productType`    | Tipo de producto   | `text`               | Excel        | —                                       | Sí                |
| `brand`          | Marca              | `text`               | Excel        | —                                       | Sí                |
| `supplier`       | Proveedor          | `text`               | Excel        | —                                       | Sí                |
| `activeAnalysis` | Activo Análisis    | `text`               | Excel        | —                                       | Sí                |
| `VATRate`        | Tasa de IVA        | `numeric_continuous` | Excel        | —                                       | Sí                |
| `clientMargin`   | Margen del Cliente | `numeric_continuous` | Excel        | —                                       | Sí                |
| `publicPrice`    | Precio Público     | `numeric_continuous` | Regla lógica | `SalesPrice * (1 + clientMargin / 100)` | Sí, calculado     |
| `totalQuantity`  | Cantidad Total     | `numeric_continuous` | Regla lógica | `QuantityOnHand + QuantityOnOrder`      | Sí, calculado     |

## 5. Propuesta de clasificación objetivo

Esta sección no es una migración. Es la propuesta que T04 debe convertir en un
manifiesto aprobado.

### 5.1 `Customer`

| Grupo                | Parámetros                                                                                                                      | Tipo objetivo recomendado  | Motivo                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------- |
| Identificación       | `personalIdType`                                                                                                                | `category`                 | Ya es categoría; requiere catálogo real y etiquetas claras.               |
| Identificación libre | `personalId`, `personalEmail`                                                                                                   | `text`                     | Identificador/correo no son categorías analíticas.                        |
| País                 | `country`                                                                                                                       | Catálogo de países         | Debe usar código ISO; `CR` no debe ser la única opción estática.          |
| Geografía CR         | `location`                                                                                                                      | `geolocation`              | Reutiliza `GEO_CR` y la cascada existente.                                |
| Código postal        | `postalCode`                                                                                                                    | `text` o catálogo validado | Depende de la definición final de códigos por país.                       |
| Identidad comercial  | `alias`                                                                                                                         | `text`                     | Valor descriptivo por cliente.                                            |
| Segmentación         | `economicGroup`, `clientType`, `customerType`, `geoZone`, `segment`, `zone`, `route`, `category`, `executive`, `activeAnalysis` | `category`                 | Son dimensiones analíticas y deben tener valores controlados.             |
| Contacto             | `contact`, `observations`                                                                                                       | `text`                     | Texto libre; no debe entrar automáticamente en filtros de análisis.       |
| Nuevo agrupador      | nombre técnico pendiente                                                                                                        | `category`                 | Debe permitir varios clientes por grupo y aparecer en filtros/agrupación. |

### 5.2 `ItemInventory`

| Grupo                   | Parámetros                                                                                 | Tipo objetivo recomendado      | Motivo                                                                                              |
| ----------------------- | ------------------------------------------------------------------------------------------ | ------------------------------ | --------------------------------------------------------------------------------------------------- |
| Clasificación           | `businessLine`, `family`, `category`, `productType`, `brand`, `supplier`, `activeAnalysis` | `category`                     | Son dimensiones analíticas administrables.                                                          |
| Excepciones solicitadas | `VATRate`, `clientMargin`                                                                  | `numeric_continuous`           | El requerimiento las define como numéricas/porcentuales. Requieren validación de rango.             |
| Calculados              | `publicPrice`, `totalQuantity`                                                             | `numeric_continuous` calculado | Son reglas lógicas; no son editables ni pueden convertirse en dropdowns sin romper sus expresiones. |

### 5.3 Excepción detectada en el requerimiento

RF-05 dice que todos los parámetros de Producto deben ser categorías salvo `Tasa de
IVA` y `Margen del Cliente`. El catálogo actual contiene además dos parámetros
numéricos calculados:

- `publicPrice`;
- `totalQuantity`.

Convertirlos a categoría sería incompatible con las expresiones lógicas actuales y
con el comportamiento de solo lectura de parámetros calculados. Se propone
mantenerlos numéricos/calculados y registrar esta excepción como una decisión
adicional antes de T04.

## 6. Reportabilidad y cliente consolidado

El reporte `customer-list`:

- requiere la tabla `Customer`;
- expone parámetros de `Customer` para agrupación;
- permite `groupBy` y `filterBy`;
- valida actualmente contra `getReportableParamNames`;
- ya tiene una demo aislada en
  [`customer-grouping-demo.md`](../customer-grouping-demo.md).

El nuevo parámetro de cliente consolidado no queda automáticamente habilitado solo
por crear un `VirtualParam`. Para que funcione de extremo a extremo, T07 deberá:

1. elegir el nombre técnico;
2. definir su catálogo;
3. incluirlo en la fuente de parámetros reportables o adaptar la estrategia;
4. incluirlo en el catálogo enriquecido;
5. probarlo como agrupación y filtro;
6. protegerlo por compañía.

## 7. Decisiones y bloqueos encontrados

### 7.1 Decisiones originales

| ID   | Estado en T00 | Evidencia o acción requerida                                                                                                       |
| ---- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| D-01 | Pendiente     | El código tiene `User.roles` y roles embebidos en `Company.businesses`; falta elegir el alcance único.                             |
| D-02 | Pendiente     | Se puede usar la matriz recomendada en `REQUERIMIENTOS_EJECUTABLES.md`, pero falta aprobación de negocio.                          |
| D-03 | Parcial       | El servidor actualmente exige usuario previamente provisionado para Google. Falta confirmar que se conserva.                       |
| D-04 | Pendiente     | Debe confirmarse si `Nacional`/`Exportación` es sugerencia editable o valor bloqueado.                                             |
| D-05 | Pendiente     | El inventario confirma que las plantillas no sirven como preferencia por usuario/tabla. Falta aprobar el alcance solo para tablas. |
| D-06 | Pendiente     | Faltan valores reales y nombres finales de catálogos de Don Gonzalo.                                                               |
| D-07 | Pendiente     | Falta la lista y redacción aprobada de tooltips.                                                                                   |
| D-08 | Pendiente     | No se puede verificar separación real de URLs, bases y secretos desde el código.                                                   |

### 7.2 Decisiones nuevas derivadas del inventario

| ID   | Decisión nueva                                 | Recomendación                                                                                                       | Bloquea  |
| ---- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | -------- |
| D-09 | Tratamiento de `publicPrice` y `totalQuantity` | Mantener ambos como numéricos calculados y fuera de la administración de categorías.                                | T04      |
| D-10 | Edición de campos físicos sincronizados        | No editar directamente desde DATABI hasta definir si se actualiza QuickBooks o se crea un override local auditable. | T05      |
| D-11 | Fuente real de valores por compañía            | Confirmar si el catálogo de categorías es global por origen, por compañía o por fuente externa.                     | T04, T07 |
| D-12 | Identidad del grupo consolidado                | Confirmar nombre técnico, unicidad, desactivación y si un cliente puede pertenecer a más de un grupo.               | T07      |

## 8. Validación pendiente contra `dev`

La aceptación completa de T00 requiere ejecutar una consulta autorizada contra
`dev`, porque el código solo define defaults. No debe inferirse que todas las
compañías tienen exactamente esos parámetros.

La consulta/inventario debe producir, sin valores de clientes ni secretos:

| Campo                | Descripción                                                        |
| -------------------- | ------------------------------------------------------------------ |
| `externalDbId`       | Identificador de la fuente enmascarado o aprobado para el reporte. |
| `companyId`          | Compañía dueña, con acceso restringido.                            |
| `typeOfOrigin`       | Debe ser `quickbooks_desktop`.                                     |
| `tableName`          | `Customer` o `ItemInventory`.                                      |
| `physicalFieldNames` | Nombres y tipos de `ExternalDb.tables[].params`.                   |
| `virtualParamNames`  | Parámetros persistidos para esa fuente/tabla.                      |
| `parameterType`      | Tipo actual de cada `VirtualParam`.                                |
| `categoriesCount`    | Cantidad, no necesariamente los valores sensibles.                 |
| `populationMethod`   | `excel`, `manual` o `logical_rule`.                                |
| `status`             | Estado de configuración del parámetro.                             |
| `missingValueCount`  | Conteo agregado por parámetro, si se autoriza.                     |

**Condición de seguridad:** si no existe una conexión de `dev` claramente
identificada, no ejecutar consultas contra Mongo ni usar `.env` de producción.

## 9. Resultado de T00

### Completado

- Se confirmó el único origen soportado actualmente.
- Se identificaron las tablas funcionales de Clientes y Productos.
- Se separaron campos físicos, parámetros virtuales y reglas calculadas.
- Se inventariaron nombres técnicos, etiquetas, tipos y población estática.
- Se identificaron parámetros no reportables.
- Se documentaron las excepciones `publicPrice` y `totalQuantity`.
- Se documentó el conflicto de edición de campos físicos sincronizados.
- Se definieron los datos exactos que debe entregar una validación de `dev`.

### No completado y debe permanecer bloqueado

- No se modificaron tipos de parámetros.
- No se limpiaron valores incompatibles.
- No se ejecutó una migración.
- No se consultaron datos reales por falta de una conexión `dev` confirmada.
- No se cerraron D-01 a D-08 ni D-09 a D-12 sin aprobación de negocio.

T00 puede marcarse como **inventario estático listo para revisión**, pero no como
**cerrado para migración** hasta resolver las decisiones y ejecutar la validación de
`dev`.
