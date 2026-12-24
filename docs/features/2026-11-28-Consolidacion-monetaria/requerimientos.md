# Requerimientos: Consolidación monetaria

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | **Requerimientos** | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Estado, alcance y contexto

**Estado: especificación actualizada y pendiente de implementación para Etapa 1.** La valoración previa vigente en reportes aplica únicamente a tablas resumen en base `CRC` desde documentos `USD` (véase el [contrato monetario](../../../packages/sharedtypes/src/reports.ts) y la [valoración de QuickBooks Desktop](../../../apps/databi-server/reports/origins/quickbooksDesktop/homeCurrency.ts)).

### Alcance general (multietapa)

En las bases de datos multimoneda (`multiCurrency === true`), DATABI debe convertir los importes en moneda extranjera a la moneda base o local de la empresa (`baseCurrency`) en **todas las tablas de datos** (resumen y detalle) y en los reportes que consumen esas tablas. **La conversión aplica tanto si la empresa utiliza clientes consolidados (`consolidatedCustomer: true`) como si no los utiliza (`consolidatedCustomer: false`).**

### Etapa 1 (alcance inmediato)

Abarca las tres transacciones de ventas de QuickBooks Desktop (6 tablas):

| Transacción | Tabla resumen | Tabla de detalle | Llave de relación (detalle → resumen) |
| --- | --- | --- | --- |
| Factura (`Invoice`) | `Invoice` (Factura) | `InvoiceLineItem` (Línea de factura) | `InvoiceLineItem.InvoiceId` → `Invoice.Id` |
| Nota de crédito (`Credit Memo`) | `CreditMemo` (Nota de crédito) | `CreditMemoLineItem` (Línea de nota de crédito) | `CreditMemoLineItem.CreditMemoId` → `CreditMemo.Id` |
| Recibo de venta (`Sales Receipt`) | `SalesReceipt` (Recibo de venta) | `SalesReceiptLineItem` (Línea de recibo de venta) | `SalesReceiptLineItem.SalesReceiptId` → `SalesReceipt.Id` |

### Etapas futuras (fuera de Etapa 1)

- `ReceivePayment`, compras (`Bill`, `BillLineItem`, `BillExpenseLine`), `PurchaseOrder` / `PurchaseOrderLineItem`, `SalesOrder` / `SalesOrderLineItem`, `Estimate` / `EstimateLineItem`, `Transaction` y saldos maestros (`Customer`, `Vendor`, `Account`).
- Evaluación de conversión del precio unitario `Rate` en líneas de detalle (Etapa 1 convierte únicamente el importe de línea `Amount`).

### Fuera de alcance

- Revalorización con tipos de cambio de mercado en vivo, tasas promedio o tasas implícitas derivadas de cocientes.
- Conversión entre monedas base distintas cuando `sourceHomeCurrency !== company.baseCurrency` sin una fuente de tipo de cambio histórico externa verificable.
- Mutación, borrado o sobreescritura de las filas importadas desde QuickBooks.
- Cálculos de tipo de cambio en el Cliente o en la capa de exportación.

## Fundamento técnico: QuickBooks Desktop y referencias contables

En QuickBooks Desktop (qbXML SDK) y servicios contables equivalentes (QuickBooks Online, Xero), la multimoneda sigue tres principios:

1. **Tasa fija a nivel de encabezado de transacción:** `ExchangeRate` se guarda en la tabla resumen al momento del documento y expresa cuántas unidades de la moneda local del archivo QuickBooks equivalen a `1` unidad de moneda extranjera:
   `ImporteEnMonedaLocalQB = ImporteEnMonedaTransacción × ExchangeRate`.
   Los registros históricos no se recalculan con tasas en vivo; las tasas de mercado solo intervienen en revalorizaciones periódicas de saldos abiertos (fuera de este alcance).
2. **Líneas siempre en la moneda de la transacción:** Las tablas de detalle no tienen moneda ni tasa propia; todos sus importes (`Amount`, `Rate`) están expresados en la moneda del encabezado.
3. **Disponibilidad real de campos en DATABI / Skyvia** (verificado en [defaultTablesByExternalDb.ts](../../../packages/sharedtypes/src/defaultTablesByExternalDb.ts) y `quickBooksDesktopNonSelectableFields`):
   - `InvoiceLineItem`, `CreditMemoLineItem` y `SalesReceiptLineItem` **no poseen** `CurrencyId`, `CurrencyName`, `ExchangeRate` ni campos `*InHomeCurrency`.
   - `Invoice`: expone `CurrencyId`, `CurrencyName`, `ExchangeRate` y `BalanceRemainingInHomeCurrency` (únicamente saldo pendiente, no el total emitido). `TotalAmount` es no seleccionable en Skyvia (`invoiceBilling = Subtotal + SalesTaxTotal`).
   - `CreditMemo`: expone `CurrencyId`, `CurrencyName`, `ExchangeRate`, `Subtotal`, `SalesTaxTotal` y `TotalAmount` (`creditMemoBilling = Subtotal + SalesTaxTotal`). `TotalAmountInHomeCurrency` es no seleccionable en Skyvia.
   - `SalesReceipt`: es la **única** tabla de ventas donde Skyvia expone **tanto `TotalAmountInHomeCurrency` como `ExchangeRate`** (además de `Subtotal`, `SalesTaxTotal`, `TotalAmount`, `CurrencyId`, `CurrencyName` y `salesReceiptBilling = TotalAmount`).

## Decisiones aprobadas

### D1 — Campo calculado de solo lectura en tablas (resolución de «Por definir» #1)

**Sí se incorpora un campo calculado de solo lectura**, evaluado **en tiempo de lectura en el Servidor** (agregación MongoDB en [tableDataService.ts](../../../apps/databi-server/services/tableDataService.ts) compartiendo el motor de valoración con los reportes), **sin persistir ni modificar** documentos importados de QuickBooks y **sin exponerlo como `VirtualParam` editable ni como parámetro obligatorio**.

**Justificación constitucional y operativa:**

- Conserva inmutables los datos sincronizados y evita desincronización por sincronización paralela (`pLimit`) o `insertOnly` cuando una tabla de detalle sincroniza antes que su resumen.
- Refleja de inmediato cambios en [Configuración avanzada](../2026-12-17-Configuracion-avanzada-empresa/requerimientos.md) (`multiCurrency`, `baseCurrency`, `currencies`, `currencyLinks`, `sourceHomeCurrency`) sin migraciones ni etiquetas obsoletas.
- Usa siempre el `ExchangeRate` histórico fijado por QuickBooks en la transacción (determinista, alineado con QBO/Xero, nunca tasas de mercado en vivo).
- Impide que un usuario modifique la fórmula saltándose los candados constitucionales de verificabilidad.

**Contrato del campo calculado (Etapa 1):**

- **Clave canónica:** `amountInBaseCurrency` (etiqueta dinámica en UI/esquema: **«Monto `<baseCurrency>`»**, p. ej., **«Monto CRC»**, **«Monto USD»**, **«Monto EUR»**, generada por `formatBaseCurrencyAmountLabel(baseCurrency)`; fallback estático `BASE_CURRENCY_AMOUNT_ALIAS_ES`: «Monto en Moneda Base»).
- **Ubicación en reportes multimoneda:** en `invoices`, `sales` (modo cliente/moneda), `total-billing` y `accounts-receivable-aging`, la columna `amountInBaseCurrency` se coloca inmediatamente después de su métrica monetaria principal (`total`, `netSales`, `total` y `totalBalance`, respectivamente), antes de columnas posteriores como `customerHierarchy`.
- **Tipo y mutabilidad:** `number` (`numeric_continuous`), solo lectura, no editable y excluido de parámetros obligatorios.
- **Tablas de detalle** (`InvoiceLineItem`, `CreditMemoLineItem`, `SalesReceiptLineItem`): convierte `Amount` usando la moneda y el `ExchangeRate` del registro padre en la tabla resumen de la misma fuente y tenant. El campo físico `Amount` permanece intacto.
- **Tablas resumen** (`Invoice`, `CreditMemo`, `SalesReceipt`): convierte el importe total canónico del documento (`invoiceBilling` / `Subtotal + SalesTaxTotal` en `Invoice`; `creditMemoBilling` / `Subtotal + SalesTaxTotal` en `CreditMemo`; `TotalAmount` / `salesReceiptBilling` en `SalesReceipt`), conservando intactos todos los campos físicos importados. Los reportes continúan valorando cualquier componente solicitado (`Subtotal`, `SalesTaxTotal`, `TotalAmount`, `BalanceRemaining`, etc.) con el mismo motor unificado.
- **Rendimiento:** cuando una consulta de `tableDataService` no filtra, busca ni ordena por `amountInBaseCurrency`, el `$lookup` y cálculo se aplazan hasta después de `$skip` / `$limit`; si el usuario filtra, busca u ordena por ese campo, se evalúan antes del `$match` / `$sort` / `$count`.

### D2 — Regla para `SalesReceipt` y `SalesReceiptLineItem` (resolución de «Por definir» #2)

- **En `SalesReceipt` (tabla resumen):**
  - Para el **total del recibo** (`TotalAmount` / `salesReceiptBilling` y `amountInBaseCurrency` de la tabla resumen): usar con prioridad el campo nativo calculado por QuickBooks **`TotalAmountInHomeCurrency`** cuando exista y sea válido, siempre que la conversión esté verificada (`sourceHomeCurrency === baseCurrency` y moneda no enlazada artificialmente). Esto respeta el principio vigente *«lo obtenido ya calculado desde QB prevalece»*, evita diferencias de `±0,01–0,02` por redondeo interno de 6–7 decimales en `ExchangeRate` y cubre registros históricos que tengan `TotalAmountInHomeCurrency` sin `ExchangeRate`. Si `TotalAmountInHomeCurrency` está ausente o nulo, usar `Decimal128(TotalAmount) × Decimal128(ExchangeRate)` con `ExchangeRate > 0`.
  - Para componentes distintos al total (`Subtotal`, `SalesTaxTotal` u overrides en reportes): usar **`ExchangeRate`** (`Decimal128(componente) × Decimal128(ExchangeRate)`), **nunca** derivar una tasa implícita `TotalAmountInHomeCurrency / TotalAmount`.
- **En `SalesReceiptLineItem` (tabla de detalle):**
  - Identificar el registro padre mediante `SalesReceiptLineItem.SalesReceiptId = SalesReceipt.Id` (misma fuente y tenant), tomar la moneda del encabezado (`CurrencyName` / `CurrencyId`) y el **`ExchangeRate`** de `SalesReceipt`, y calcular `Decimal128(Amount) × Decimal128(ExchangeRate)` — consistente con `InvoiceLineItem` y `CreditMemoLineItem`.
  - **Prohibido** prorratear `TotalAmountInHomeCurrency` o derivar una tasa implícita entre líneas: en QuickBooks `TotalAmountInHomeCurrency` incluye impuestos y descuentos de encabezado, y derivar una tasa implícita viola la Constitución. La suma de líneas convertidas puede diferir en `±0,01–0,02` respecto de `TotalAmountInHomeCurrency` por el redondeo propio de QuickBooks.

### D3 — Regla de conversión general y cumplimiento constitucional (invariantes no negociables)

1. **Aritmética decimal exacta:** Todas las multiplicaciones y sumas se ejecutan en `Decimal128` en MongoDB (y texto decimal canónico / `BigInt` en `_homeCurrency`), preservando signo (p. ej., líneas negativas o descuentos: `-10 × 500 = -5000`) y distinguiendo cero conocido (`0`) de dato no disponible (`null`).
2. **Independencia de clientes consolidados:** La conversión se gobierna por `multiCurrency`, `baseCurrency`, `currencies`, `currencyLinks` y `sourceHomeCurrency`, **nunca** condicionada a `consolidatedCustomer === true`.
3. **Transacción en moneda base:** Si la moneda resuelta de la transacción (tras aplicar `currencyLinks` vigentes si existen) coincide con `baseCurrency`, el importe convertido es el propio importe decimal sin multiplicación.
4. **Candado de verificabilidad para moneda extranjera:** Multiplicar por `ExchangeRate` (o usar `*InHomeCurrency` de QuickBooks) está autorizado **únicamente** cuando se cumplen las tres condiciones siguientes:
   - `sourceHomeCurrency === company.baseCurrency` (sea `CRC`, `USD` o `EUR`), porque `ExchangeRate` en QuickBooks siempre expresa unidades de la moneda local del archivo QuickBooks por `1` unidad extranjera;
   - la moneda de la transacción es reconocida y permitida por la configuración de la empresa (`multiCurrency === true` y dentro de `currencies`);
   - la moneda **no** fue reetiquetada artificialmente por `currencyLinks` (`currencyWasLinked === false`).
   - Si el importe es `0` conocido, el resultado convertido es `0` sin exigir tasa.
   - Si `ExchangeRate` es decimal válido y `> 0`, el resultado es `Decimal128(importe) × Decimal128(ExchangeRate)`.
5. **Casos no verificables o faltantes (prohibido inventar tasas, totales o ceros):**
   - `sourceHomeCurrency !== company.baseCurrency` (p. ej., fuente en `CRC` —incluso por valor predeterminado `CRC`— con empresa base `USD`): devolver `null` y motivo `unsupported`. Nunca etiquetar un monto en `CRC` como `USD`/`EUR` ni aplicar `ExchangeRate` hacia otra moneda base.
   - `currencyWasLinked === true` y la moneda resultante difiere de `baseCurrency`: devolver `null` y motivo `unsupported`.
   - Moneda ausente o desconocida (`REPORT_UNKNOWN_CURRENCY`): devolver `null` y motivo `unsupported` (no asumir silenciosamente la moneda base).
   - En tabla de detalle: tabla resumen ausente en la fuente configurada, llave foránea faltante (`InvoiceId`, `CreditMemoId`, `SalesReceiptId`) o línea huérfana (sin encabezado coincidente en la misma fuente): devolver `null` y motivo `missing-data`.
   - `ExchangeRate` faltante (o campo no configurado/sincronizado en una conexión existente): devolver `null` y motivo `missing-data`.
   - `ExchangeRate <= 0` o no numérico, o importe no numérico válido: devolver `null` y motivo `invalid-data`.
   - Con `multiCurrency === false` (monomoneda): las filas de monedas distintas a `baseCurrency` se excluyen según [Configuración avanzada](../2026-12-17-Configuracion-avanzada-empresa/requerimientos.md) sin borrar datos; las de `baseCurrency` conservan su importe exacto.
6. **Aislamiento multiempresa y autorización (Constitución del Servidor, ERS §3.1–3.4 y §3.10):**
   - Toda consulta resuelve `companyId`, `dataDbName` y `externalDb` desde los registros persistidos en el Servidor y verifica permisos efectivos (`data_viewer:read` en el visor de datos, `report:read` en reportes); nunca confía en `companyId` ni `baseCurrency` enviados por el cliente.
   - El `$lookup` de detalle a resumen se restringe estrictamente a la colección de la **misma `externalDbId`** dentro de la base de datos del **mismo tenant** (`DynamicModelRegistry.getCollectionName(summaryTable, externalDbId)`). Nunca cruza fuentes ni empresas.
7. **Preservación de contratos y fronteras (Constitución Cliente y SharedTypes):**
   - El Cliente nunca multiplica por tipos de cambio; presenta el valor calculado por el Servidor, la etiqueta de `baseCurrency` y distingue `null` (no disponible/vacío) de `0`. Al cambiar de empresa limpia la caché para evitar fugas entre tenants.
   - SharedTypes mantiene compatibilidad hacia atrás en alias, contratos de tabla y `_homeCurrency` (`ReportHomeCurrencyValues`), sin lógica de ejecución ni consultas.

## Responsabilidades por capa

| Aspecto | Frontend (FE) | Backend (BE) | SharedTypes |
| --- | --- | --- | --- |
| Regla de conversión y candados constitucionales | No calcula tasas ni conversiones. | Autoridad única en el motor unificado de valoración (reportes + `tableDataService`). | No ejecuta cálculos ni consultas. |
| Campo `amountInBaseCurrency` | Muestra la columna como solo lectura con etiqueta `Monto <baseCurrency>` (p. ej., «Monto CRC») junto a la métrica monetaria principal en reportes multimoneda; distingue `null` de `0`. | Lo proyecta en lectura (`tableDataService`) para las 6 tablas de Etapa 1 con alias `formatBaseCurrencyAmountLabel(baseCurrency)`; aplaza `$lookup` tras paginar cuando no hay filtro/búsqueda/orden sobre el campo. | Declara `formatBaseCurrencyAmountLabel(baseCurrency)`, fallback `BASE_CURRENCY_AMOUNT_ALIAS_ES` y metadato de solo lectura/no editable; excluido de parámetros obligatorios. |
| `SalesReceipt` y líneas de detalle | Consume los valores devueltos por el Servidor. | Prioriza `TotalAmountInHomeCurrency` solo para el total de `SalesReceipt`; usa `ExchangeRate` para componentes y para `SalesReceiptLineItem`, `InvoiceLineItem` y `CreditMemoLineItem`. | Conserva nombres físicos y llaves de relación sin alterar campos sincronizados. |
| Metadatos `_homeCurrency` y totales parciales | Renderiza estado completo, parcial o no disponible y evita mostrar `null` como `0`. | Conserva `currency` = `baseCurrency`, valores decimales canónicos y motivos (`missing-data`, `invalid-data`, `unsupported`). | Mantiene el contrato `ReportHomeCurrencyValues` y `sumReportHomeCurrencyRows`. |
| Aislamiento y cambio de empresa | Invalida caché y respuestas tardías al cambiar de empresa. | Resuelve tenant y `externalDbId` desde registros persistidos; `$lookup` aislado por fuente y tenant. | Sin estado de sesión ni de tenant. |

### Frontera de responsabilidad

- **Este spec** decide cuándo y cómo un importe puede valorarse a `baseCurrency`, agregarse y representarse como parcial o no recuperable en tablas de datos y reportes.
- **Moneda base, `multiCurrency`, `currencies`, `currencyLinks` y `sourceHomeCurrency`** pertenecen a [Configuración avanzada por empresa](../2026-12-17-Configuracion-avanzada-empresa/requerimientos.md). Cambiar esas declaraciones conserva los datos históricos sin mutarlos y nunca autoriza conversiones no verificables.
- **Esquemas, llaves de relación y alias de QuickBooks Desktop** pertenecen a [Clientes, artículos y contratos de QuickBooks](../2026-11-28-Clientes-y-articulos/requerimientos.md).
- **Visor genérico y parámetros obligatorios** pertenecen a [Visor y parámetros por empresa](../2026-11-29-Parametros-obligatorios-por-empresa/requerimientos.md).
- **API de reportes y reglas de cada tipo** pertenecen a [Reportes](../2026-11-28-Reportes/requerimientos.md) y [Tipos de reportes](../2026-11-29-Tipos-de-reportes/requerimientos.md).
- **Presentación decimal, escala (`U`/`K`/`M`), leyendas y archivos exportados** pertenecen a [Plantillas y archivos](../2026-11-28-Plantillas-y-archivos/requerimientos.md).
- **Importación y sincronización sin mutación de filas convertidas** pertenecen a [Observabilidad de sincronización](../2026-11-28-Observabilidad-de-sincronizacion/requerimientos.md).

## Prerrequisito operativo para conexiones existentes

Las conexiones ya creadas deben tener seleccionados y sincronizados `ExchangeRate`, `CurrencyName` / `CurrencyId` (y `TotalAmountInHomeCurrency` en `SalesReceipt`) en sus tablas resumen (`Invoice`, `CreditMemo`, `SalesReceipt`). Si una conexión antigua omite `ExchangeRate`, la conversión devolverá `null` con motivo `missing-data` hasta configurar el campo y resincronizar.

## Criterios de aceptación

- [ ] **AC-01 (Etapa 1 completa):** Las 6 tablas (`Invoice`, `InvoiceLineItem`, `CreditMemo`, `CreditMemoLineItem`, `SalesReceipt`, `SalesReceiptLineItem`) exponen `amountInBaseCurrency` en solo lectura en el Servidor sin modificar documentos importados.
- [ ] **AC-02 (Independencia de consolidación):** En multimoneda (`multiCurrency: true`), la conversión opera tanto con `consolidatedCustomer: true` como con `consolidatedCustomer: false`, tanto en tablas de datos como en `_homeCurrency` de reportes.
- [ ] **AC-03 (Conversión verificable en CRC, USD y EUR):** Con `sourceHomeCurrency === baseCurrency` y `!currencyWasLinked`, los importes en moneda base se preservan sin multiplicar y los importes en moneda extranjera permitida se multiplican en `Decimal128` por `ExchangeRate`.
- [ ] **AC-04 (Candado constitucional por discrepancia o enlace):** Si `sourceHomeCurrency !== baseCurrency` (incluido el default `CRC` frente a base `USD`/`EUR`) o `currencyWasLinked === true` con moneda distinta de `baseCurrency`, el resultado es `null` con motivo `unsupported` y nunca se etiqueta como otra moneda.
- [ ] **AC-05 (Regla `SalesReceipt`):** El total de `SalesReceipt` prioriza `TotalAmountInHomeCurrency` cuando es válido y recurre a `TotalAmount × ExchangeRate` si falta. Componentes distintos al total y `SalesReceiptLineItem` usan `ExchangeRate` del encabezado; nunca se deriva una tasa implícita.
- [ ] **AC-06 (Tablas de detalle y casos borde):** Líneas huérfanas, tabla resumen ausente o llave foránea faltante devuelven `null` (`missing-data`); `ExchangeRate <= 0` o no numérico o importe inválido devuelven `null` (`invalid-data`); `Amount = 0` devuelve `0` sin exigir tasa; importes negativos preservan su signo.
- [ ] **AC-07 (Monomoneda y moneda desconocida):** Con `multiCurrency: false`, las filas distintas a `baseCurrency` se excluyen sin borrado; una moneda ausente o desconocida produce `null` (`unsupported`) sin asumir la moneda base.
- [ ] **AC-08 (Aislamiento multiempresa y multifuente):** Dos fuentes del mismo tenant con igual `Invoice.Id` no mezclan encabezados ni tasas en el `$lookup`; los permisos efectivos (`data_viewer:read` / `report:read`) se validan en Servidor sin confiar en el tenant del cliente.
- [ ] **AC-09 (No editabilidad y rendimiento):** `amountInBaseCurrency` no aparece como `VirtualParam` editable ni como parámetro obligatorio. Sin filtros/orden/búsqueda sobre `amountInBaseCurrency`, el `$lookup` ocurre después de paginar.
- [ ] **AC-10 (UI y exportaciones):** Cliente y exportaciones muestran el valor calculado por el Servidor con etiqueta de `baseCurrency`, distinguen `null` de `0`, no realizan multiplicaciones FX y descartan caché al cambiar empresa.

Trazabilidad: ERS §3.1–3.4, §3.5–3.7, §3.10 y §5; Constituciones de Servidor, Cliente y SharedTypes.
