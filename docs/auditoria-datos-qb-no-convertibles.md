# Auditoría de registros no convertibles a moneda base (QuickBooks Desktop / Skyvia)

> **Conexión auditada:** `Gonzalo Conexion Todas Las Tablas` (`externalDbId: 6a892d05836908e566a2227a`, tenant `tenant_6a55f9f870ac3387df21a7a9`, base `CRC`, `multiCurrency: true`, `currencies: ["CRC", "USD"]`, `sourceHomeCurrency: "CRC"`).
> **Fecha de verificación:** 2026-12-23.
> **Relación con spec:** [Requerimientos](requerimientos.md) | [Plan](plan.md) | [Validación](validacion.md).

## 1. Resumen ejecutivo (Antes vs Después)

| Tabla | Total | Convertibles (Antes) | Convertibles (Después) | No convertibles (`null`) | Causa / Estado |
| --- | ---: | ---: | ---: | ---: | --- |
| `Invoice` | 18,034 | 18,034 | **18,034 (100%)** | **0** | Completo |
| `CreditMemo` | 2,300 | 1,597 | **2,300 (100%)** | **0** | **Resuelto en Databi** (`703` docs USD recuperaron `ExchangeRate` real desde QB/Skyvia; los otros `5` USD tenían monto `0` y también recibieron tasa) |
| `SalesReceipt` | 25 | 25 | **25 (100%)** | **0** | Completo |
| `InvoiceLineItem` | 30,000 | 21,850 | **21,850** | 8,150 | Líneas de texto/espaciado en QuickBooks (`ItemId: null`, `Amount: null`) |
| `CreditMemoLineItem` | 5,000 | 2,300 | **3,339** | 1,661 | **Resuelto en Databi:** `1,039` líneas USD ya convierten. Quedan `1,656` líneas de texto/Hacienda sin `Amount` + `5` líneas CRC con ítem pero sin `Amount` en QB |
| `SalesReceiptLineItem` | 191 | 129 | **129** | 62 | Líneas de texto/espaciado en QuickBooks (`ItemId: null`, `Amount: null`) |

## 2. Problemas de Databi identificados y resueltos

1. **`CreditMemo.ExchangeRate` omitido en la configuración de tabla legada (`6a892d05836908e566a2227a`):**
   - **Causa:** QuickBooks/Skyvia **sí** exponía `ExchangeRate` en las notas de crédito, pero el documento `ExternalDb` legado solo tenía 13 parámetros configurados para `CreditMemo` (`ExchangeRate` faltaba). Como `syncTable` selecciona solo los parámetros configurados y `DynamicModelRegistry` usa `strict: true`, nunca se importó.
   - **Impacto:** `703` notas de crédito USD y `1,039` líneas USD quedaban en `null` (`1,742` registros), y reportes consolidados (`total-billing`, `sales` consolidado) marcaban `missing-data`.
   - **Corrección permanente:** Se agregó `reconcileQuickBooksCurrencyParams` en [quickBooksDesktopHandler.ts](../../../apps/databi-server/externalDbHelpers/quickBooksDesktopHandler.ts) y su invocación automática en [externalDbGenericMaster.ts](../../../apps/databi-server/externalDbHelpers/externalDbGenericMaster.ts) para incorporar campos seleccionables de moneda faltantes (`CurrencyId`, `CurrencyName`, `ExchangeRate`, `TotalAmountInHomeCurrency`) en las tablas resumen de ventas y recargar el esquema estricto de Mongoose sin añadir campos no seleccionables.
   - **Backfill ejecutado:** Script [backfill-qb-creditmemo-exchange-rate.ts](../../../apps/databi-server/scripts/backfill-qb-creditmemo-exchange-rate.ts) (`pnpm --filter './apps/databi-server' run backfill:qb-exchange-rates --apply --source 6a892d05836908e566a2227a`). Se obtuvieron `709` notas de crédito USD desde QuickBooks/Skyvia en bloques balanceados (`2018-2021`: 326, `2022`: 268, `2023-2026`: 115) y se actualizaron **`708/708`** documentos pendientes en MongoDB (`0` tasas faltantes o inválidas en QuickBooks; `0` no encontrados; no se inventó ni sobrescribió ningún importe).
   - **Verificación posterior:** `total-billing` en `01-01-2026..22-12-2026` (`₡327,552,685.7551`) y `01-01-2025..31-12-2025` (`₡310,761,408.8255`) ya devuelven sin `missing-data` ni `reasons`.
2. **Caché de 5 minutos en el Visor de tablas al guardar Configuración avanzada:**
   - Se añadió el callback `onSaved` en [CompanyAdvancedSettingsTab.tsx](../../../apps/databi-client/src/components/companies/CompanyAdvancedSettingsTab.tsx) y la invalidación explícita `invalidateCache({ dbId: source.id })` en [gestion-de-empresas/page.tsx](../../../apps/databi-client/src/app/(dashboard)/centro-de-ajustes/gestion-de-empresas/page.tsx).

## 3. Registros que permanecen en `null` (comportamiento/datos de QuickBooks)

### 3.1 Notas de crédito USD sin `ExchangeRate` en QuickBooks

- **Total confirmado en QuickBooks/Skyvia:** **`0`** (las `708` notas de crédito USD sincronizadas tienen `ExchangeRate > 0` válido en QuickBooks Desktop).

### 3.2 Líneas de texto, comentario y Factura Electrónica CR sin artículo ni importe (`ItemId: null`, `Amount: null`)

En QuickBooks Desktop estas filas no representan partidas monetarias: se usan para líneas en blanco, comentarios y metadatos de Factura Electrónica (p. ej. `Desc: "Clave: 506..."`, `Desc: "Consecutivo: ..."`). Se verificó en muestras que `diffFromSubtotal === 0` al sumar solo las líneas numéricas, por lo que devolver `amountInBaseCurrency: null` es **contablemente correcto**.

| Tabla | Moneda del encabezado | Cantidad | Ejemplos reales (`Id` → `RefNumber` padre) |
| --- | --- | ---: | --- |
| `InvoiceLineItem` | `CRC` | 8,053 | `28DB-1532124877` (`142105`), `291D-1532127234` (`142114`), `6AE9E-1577142832` (`Quantity: 0`, `Amount: null`) |
| `InvoiceLineItem` | `USD` | 97 | `14EC9-1542919222` (`143611`), `18FC4-1544050258` (`143742`), `1A7D7-1544566158` (`143807`) |
| `CreditMemoLineItem` | `CRC` | 1,073 | `39F4D-1553897884` (`2435`), `39F4E-1553897884` (`Desc: "Clave: 506..."`), `39F4F-1553897884` (`Desc: "Consecutivo: ..."`) |
| `CreditMemoLineItem` | `USD` | 583 | `56F15-1568846848` (`312`), `56F16-1568846848` (`Desc: "Clave: 506..."`), `56F17-1568846848` (`Desc: "Consecutivo: ..."`) |
| `SalesReceiptLineItem` | `CRC` | 38 | `56DFF-1568825583` (`4`), `EED3A-1681317128` (`17`), `11C45F-1716505797` (`22`) |
| `SalesReceiptLineItem` | `USD` | 24 | `94B5F-1602094829` (`8`), `AEF5D-1621873594` (`10`), `BB84E-1633979167` (`11`) |

### 3.3 Líneas de `CreditMemoLineItem` con `ItemId` pero sin `Amount` en QuickBooks (5 registros, todos en `CRC`)

| `Id` línea | `CreditMemoId` (`RefNumber`) | Fecha | `ItemName` | `Desc` | `Quantity` | `Rate` | `Amount` | Motivo |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | --- |
| `9315-1536851990` | `9123-1536851990` (`15050`) | 2018-09-13 | `.` | `DEFECT. BOLETA 4019 FACT. 142892` | `null` | `null` | `null` | Ítem separador/nota usado en QB sin importe |
| `9333-1536966017` | `932F-1536966017` (`006`) | 2018-09-14 | `.` | `ERROR AL FACT.` | `null` | `null` | `null` | Ítem separador/nota usado en QB sin importe |
| `9367-1536968349` | `9363-1536968349` (`2373`) | 2018-09-14 | `.` | `DESC. 3 Y 7%` | `null` | `null` | `null` | Ítem separador/nota usado en QB sin importe |
| `854E2-1592928863` | `854DE-1592928863` (`552`) | 2020-06-23 | `Sub-Total` | `Sub-Total` | `4` | `null` | `null` | Línea de subtotal sin monto en QB |
| `854E6-1592928863` | `854DE-1592928863` (`552`) | 2020-06-23 | `Sub-Total` | `Sub-Total` | `2` | `null` | `null` | Línea de subtotal sin monto en QB |

## 4. Incidencias y limitaciones verificadas de Skyvia / QuickBooks Desktop

1. **Paginación en bucle de Skyvia (> 500 filas en una consulta):**
   - Al consultar `CreditMemo` para el rango `2021-2023` con `pageSize: 500`, Skyvia devolvió `nextPageToken` repetidamente con las **mismas 500 filas** (sin avanzar). Se mitigó en el script de backfill dividiendo por rangos anuales balanceados (`<= 350` filas por bloque) y agregando corte por páginas duplicadas.
2. **Columnas no seleccionables / palabras reservadas en Skyvia:**
   - `CreditMemo.TotalAmountInHomeCurrency` → HTTP 400: `Unknown column 'TotalAmountInHomeCurrency'.`
   - `Invoice.TotalAmount` → excluido en `quickBooksDesktopNonSelectableFields`.
   - `InvoiceLineItem` con columna explícita `Desc` → HTTP 400: `Unexpected symbol 'Desc'.`
3. **Sincronizaciones iniciales incompletas en `6a892d05836908e566a2227a` (fuera del backfill de tasas):**
   - `InvoiceLineItem`: `initiallySynced: false`, `lastSync: 2020-11-09T00:04:59.000Z` (30,000 filas; faltan líneas posteriores a esa fecha).
   - `CreditMemoLineItem`: `initiallySynced: false`, `lastSync: 2023-07-19T04:38:54.000Z` (5,000 filas; faltan líneas posteriores a esa fecha).
   - `CreditMemo` en QuickBooks tiene `709` notas de crédito USD frente a `708` en MongoDB (hay `1` nueva posterior a `lastSync: 2026-06-15T19:06:49.000Z`).
4. **Líneas `Sub-Total` con `Amount` poblado en QuickBooks:**
   - En `SalesReceipt` `RefNumber: 11` (`BB829-1633979167`), `RefNumber: 12` (`BB844-1633979259`) y `RefNumber: 13` (`DE9B1-1665500732`), QuickBooks incluye una línea de artículo `ItemName: "Sub-Total"` con su propio `Amount` (más una línea de descuento `RatePercent: -5`, p. ej. `Amount: -15.6`). Al sumar todas las líneas numéricas sin excluir `Sub-Total`, la suma resulta ~2× el `Subtotal` del encabezado (`608.50` vs `296.45` en Ref `11`). Se debe excluir `Sub-Total` antes de realizar cualquier agregación/cuadre visual de líneas contra encabezados.
5. **Rango de fechas sin dólares en la consulta del usuario:**
   - En `6a892d05836908e566a2227a`, los registros USD llegan hasta: `Invoice` `2026-06-10`, `CreditMemo` `2026-05-29` y `SalesReceipt` `2023-03-29`. Las consultas con rango `23-06-2026..23-12-2026` solo devuelven facturas CRC (29 registros) porque no existen transacciones USD en ese intervalo.
