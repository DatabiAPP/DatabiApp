# Requerimientos: Visor y parámetros por empresa

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | **Requerimientos** | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Requerimientos: Visor de datos y parámetros

### Alcance, decisiones y contexto

El visor presenta tablas de la fuente elegida para la empresa activa y permite configurar parámetros virtuales a través del Servidor. No define permisos, endpoints ni un catálogo propio de campos físicos. Trazabilidad: ERS §3.5–3.6. Para Customer e Items, consultar el [inventario del Servidor](../2026-11-28-Clientes-y-articulos/requerimientos.md#inventario-vigente) y el [contrato de campos y alias de SharedTypes](../2026-11-28-Clientes-y-articulos/requerimientos.md).

#### Frontera de responsabilidad

- Este paquete gobierna componentes y comportamiento genéricos de tablas: caché, paginación, medición, fijación de columnas, acciones y parámetros virtuales.
- Las columnas disponibles, filtros permitidos y datos calculados de un reporte siguen al [catálogo de tipos](../2026-11-29-Tipos-de-reportes/requerimientos.md) y al [servidor](../2026-11-28-Reportes/requerimientos.md).
- El layout específico de filtros de Reportes puede conservarse en [Reportes del cliente](../2026-11-28-Reportes/requerimientos.md), sin convertir el visor genérico en propietario de reglas de negocio.
- Los campos calculados de moneda base evaluados en el Servidor (Etapa 1: `amountInBaseCurrency` en las 6 tablas de ventas, propiedad de [Consolidación monetaria](../2026-11-28-Consolidacion-monetaria/requerimientos.md)) son de solo lectura: el visor nunca realiza multiplicaciones de tipo de cambio, distingue `null` (no disponible) de `0` y el Servidor aplaza el `$lookup` hasta después de paginar cuando no hay filtro, búsqueda ni orden sobre ese campo.

#### Consulta, estado y caché

En Listados generales se muestra la estructura con selectores inhabilitados mientras se restaura la sesión y se comprueba el acceso; el mensaje de carga aparece dentro del espacio del visor. Las consultas y los datos del visor no se montan hasta confirmar `data_viewer:read` para la empresa activa. Sin permiso, el espacio queda vacío; un error al consultar permisos se muestra en ese espacio. El permiso de lectura de reportes no da acceso al visor.

En **Listados generales**, al cargar las fuentes de la empresa activa se elige la primera disponible y su primera tabla. Una elección manual válida se conserva; al desaparecer la fuente o tabla, se elige la primera alternativa. Los selectores sin opciones permanecen inhabilitados, incluidos filtros con «Todos» sin valores reales. La tabla mostrada y la consultada usan las mismas [opciones de fuente](../../../apps/databi-client/src/config/visibleSchema.ts), incluido el catálogo predeterminado por origen cuando corresponde. Una actualización de fuentes en curso no desmonta el resultado existente de la misma empresa.

- [DataViewer](../../../apps/databi-client/src/components/tableViewer/DataViewer.tsx) recibe columnas, filas, carga y error; conserva la estructura de la tabla y la paginación al cambiar de estado.
- Cada consumidor consulta y mantiene la caché en la capa que conoce su contexto. Las claves incluyen todos los criterios que cambian el resultado y la autorización. Cambiar empresa, fuente, tabla o filtro descarta respuestas obsoletas; cambiar de página no repite solicitudes ya resueltas.
- El detalle adicional se consulta al abrirlo, salvo que el contrato del consumidor lo incluya en la respuesta inicial. El contenedor limita el desplazamiento de la tabla a su área.
- La caché del visor separa datos y esquema. Las claves de datos abarcan fuente, tabla y consulta; la invalidación conserva esa granularidad y evita volver a poblar la caché con respuestas tardías.
- La limpieza por antigüedad o capacidad no descarta el esquema de la tabla activa mientras se presentan sus datos. Al volver a consultar un esquema vencido se mantiene la comprobación de vigencia; cerrar sesión o cambiar de empresa sigue vaciando la caché.
- La última actualización procede de `lastSync` de la tabla en el catálogo de fuentes, no de la hora de descarga de una página. Se mantiene al paginar y filtrar, cambia con la tabla seleccionada o su sincronización y no se inventa una fecha cuando falta ese dato.
- La carga del [hook de consulta](../../../apps/databi-client/src/hooks/useTableViewer.ts) depende de la consulta y el esquema seleccionados; una petición pendiente de otra tabla no oculta sus filas ni vuelve a renderizarlo. Las columnas derivadas conservan su referencia al paginar.
- Al guardar parámetros o importar sus valores desde Excel, se invalidan y recargan las filas una sola vez, sin eliminar ni volver a solicitar el esquema que no cambió.

#### Parámetros virtuales

Las reglas de fórmula deben coincidir entre el [editor](../../../apps/databi-client/src/lib/virtualParamEditorRules.ts), el [contrato compartido](../../../packages/sharedtypes/src/logicalRule.ts) y el [compilador del Servidor](../../../apps/databi-server/utils/logicalRuleCompiler.ts): sintaxis, operandos, tipos de resultado y agregaciones. Se preservan las restricciones de campos y dependencias; las fórmulas no se ejecutan como JavaScript.

#### Filtros y personalización

Los filtros pertenecen a cada consumidor y se presentan antes del visor. Todo filtro que cambie el resultado forma parte de la consulta y la clave de caché y reinicia la página a 1. Para conjuntos paginados, el servidor filtra antes de contar y paginar; el cliente no descarga el historial completo para filtrarlo. Si una búsqueda solo cubre la página actual, la interfaz lo indica.

Para ocultar columnas y ajustar su espacio, reutilizar [ColumnVisibilityModal](../../../apps/databi-client/src/components/columnVisibility/ColumnVisibilityModal.tsx), [ColumnSizingMenu](../../../apps/databi-client/src/components/tableViewer/ColumnSizingMenu.tsx) y [DataViewerProvider](../../../apps/databi-client/src/components/tableViewer/DataViewerContext.tsx). Mantener al menos una columna visible, preservar el orden y significado de las columnas y permitir el desplazamiento cuando no caben.

Los visores en modales comienzan con el ajuste automático de columnas desactivado y mantienen su configuración independiente del visor de la página.

#### Menús del visor

En **Más acciones**, las opciones de visor y los submenús llevan iconos adecuados. Cuando un grupo semántico supera tres opciones, agrupar las relacionadas en submenús. Los visores de datos y actividad mantienen directamente sus tres acciones de columnas.

El visor de reportes separa **Formato** de **Columnas y filas**. El primero agrupa formato de cifras y escala; el segundo reúne ajuste de columnas, totales y vista resumida cuando están disponibles. Las opciones de totales CRC y USD comparten el mismo icono de moneda. Las selecciones de formato, escala y totales muestran su indicador a la derecha.

Al seleccionar ajustes de columnas, formato, escala o totales, el menú y el foco permanecen; las acciones que abren diálogos cierran el menú. El guardado de formato y escala no bloquea visualmente las opciones y admite cambios sucesivos; su alcance, persistencia y manejo de errores se detallan en [Reportes](../2026-11-28-Reportes/requerimientos.md#formato-y-escala-del-visor).

#### Ancho y acciones de fila

La última columna se llama **Acciones** y solo aparece cuando alguna fila ofrece una acción. Sus acciones se centran; la columna queda fijada a la derecha de forma predeterminada y puede fijarse o liberarse desde el menú del visor. Su encabezado permanece en la primera fila durante el desplazamiento vertical. Al fijarla, mantiene fondo opaco y un único separador izquierdo que llega desde el encabezado hasta el pie del área de tabla, incluso si hay pocas filas.

El ancho de **Acciones** tiene un mínimo de 96 px. El espacio restante se reparte entre las columnas de datos según su tipo y sus límites, sin superar el espacio disponible; el sobrante final se asigna a **Acciones**. Cada columna conserva su primera medición por tabla aunque cambien la página o los valores. Durante la carga, las filas de datos esperan a que estén disponibles sus anchos calculados. La medición y el reparto inicial del espacio se aplican antes de mostrar las filas, y los cambios de ancho no se animan; así se evita que el contenido se desplace mientras termina de calcularse el layout. Si los anchos calculados caben, la tabla no añade desplazamiento horizontal; si no caben, el desplazamiento permanece disponible.

La acción de ver detalle reutiliza el componente Button con variante ghost y el patrón accesible de las acciones existentes. Los textos, tooltips y etiquetas accesibles usan el catálogo español.

## Backend (BE) — Requirements: Company-required parameters

### Scope, decisions, and context

A company Admin or the application owner can configure which DATABI parameters users should populate after a QuickBooks Desktop import. Rules apply to one company and one canonical table across that company's QuickBooks connections. Missing values are a data-entry task, not a synchronization failure or a write error. Imports and authorized partial saves remain allowed.

#### SharedTypes catalog

Use the QuickBooks Desktop `defaultParams` in the [SharedTypes table catalog](https://github.com/IKxvxn/databi-sharedtypes/blob/main/src/defaultTablesByExternalDb.ts) as the source of truth. Only defaults that users can populate through the existing manual or Excel workflows are eligible. The runtime catalog is authoritative; this snapshot is not a second list:

| Canonical table | Eligible keys | Calculated defaults (ineligible) |
|---|---|---|
| `Customer` | `personalIdType`, `personalId`, `personalEmail`, `contactEmail`, `country`, `location`, `postalCode`, `alias`, `consolidatedCustomer`, `economicGroup`, `clientType`, `customerType`, `geoZone`, `segment`, `zone`, `route`, `category`, `executive`, `activeAnalysis`, `contact`, `observations` | None |
| `Items` | `businessLine`, `family`, `category`, `productType`, `brand`, `supplier`, `activeAnalysis`, `VATRate`, `clientMargin` | `publicPrice`, `totalQuantity` |
| `CreditMemo`, `Invoice`, `SalesReceipt` | None | `creditMemoBilling`, `invoiceBilling`, `salesReceiptBilling`, respectively; read-only server-calculated `amountInBaseCurrency` (Stage 1) |
| `CreditMemoLineItem`, `InvoiceLineItem`, `SalesReceiptLineItem` | None | Read-only server-calculated `amountInBaseCurrency` (Stage 1) |
| Other tables, including `Vendor` | None | None |

Use canonical keys in storage and requests and aliases for display. Raw fields, source-specific custom parameters, and computed rules are out of scope. QuickBooks item source tables routed into `Items` share its rules. `location` is one selectable parameter and uses the existing geographic validation rules. The read-only `amountInBaseCurrency` field governed by [Currency consolidation](../2026-11-28-Consolidacion-monetaria/requerimientos.md) is computed on read, non-editable, and ineligible as a required parameter.

#### Company Management and Data Viewer

- Company Management uses the dashboard's active company for both the profile and required parameters. There is no separate company selector or configuration without an active company. Authorized company creation remains available without an active company.
- Company Management groups **Required Parameters** as its own section inside **Advanced Settings**, not as a separate top-level tab. This visual grouping must not require `company_settings:update`: an authorized user with only `company_required_parameters:manage` must still be able to open and save this section. Preserve the existing permission checks, per-table state, and independent save path. The section shows one independent group per eligible table, with no table dropdown. Each supports individual selection, **Select All**, **Deselect All**, and explicit save. Saving no selections clears that table's rules. Report save errors, keep unsaved selections on failure, and do not carry selections or late save results into a different company or table. See [Acceso y empresa activa](../2026-11-28-Acceso-y-empresas/requerimientos.md).
- The Viewer starts with all rows visible. A persistent notice above the grid reports the number of incomplete rows across the active source and table, not just the current page or search result. It stays visible during loads for that table and disappears after a successful response reports zero. The notice action clears conflicting filters to reveal the incomplete rows.
- Mark incomplete rows in the grid, including the last row. In row details, list missing parameters by display label even when they are not in the default detail layout. Authorized users can edit the row; read-only users can see what is missing without gaining edit rights. Leave bulk template upload in the toolbar, not the detail modal.
- Align the missing-parameter filter with the [import date filter](../2026-11-29-Filtro-por-fecha-de-importacion/requerimientos.md). Keep the filter label on one line and place the unchecked **Incomplete only** checkbox to the right of the dropdown. Explain how to find all incomplete records or filter by a specific parameter. These filters operate on rows and compose with search, date, and pagination; the filtered total is separate from the notice count.
- Refresh status and totals after a successful partial save. A row is complete only after its last missing value is filled; clearing a required value makes it incomplete again. If the refresh fails, show an error instead of reporting zero or marking the row complete.

#### Server contract and tenant isolation

- Store one rule set per company, provider, and canonical table, with selected keys and the actor and time of the last successful change. Companies with no rules have no completeness warnings. Evaluate current rules on read, without rewriting rows or requiring a sync. A retired catalog key must be visible to administrators for removal, not presented as an unfillable task in the Viewer.
- Validate the company, table, and eligible keys on the Server. Missing means absent, `null`, blank or whitespace-only text, or an empty typed value; valid `0` and `false` count as populated. Use the same criteria for row annotations, filters, and counts. Count and filter before pagination.
- Only a tenant Admin in the target company or the owner with `company_required_parameters:manage` may read or write management settings. `company_settings:update` alone is not sufficient. The dedicated owner capability still grants API access to settings, not Viewer or row edit access, and does not add companies to the dashboard selector.
- The Viewer resolves the persisted source owner and applies the existing read and edit permissions. It exposes completeness information only for the authorized company's data, without granting settings access. See [tenant isolation and RBAC](../2026-11-28-Acceso-y-empresas/requerimientos.md).
