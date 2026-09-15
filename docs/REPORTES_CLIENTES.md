# Reportes de clientes

## Flujo general

La página `/reportes/clientes` obtiene el catálogo de reportes desde el backend y permite ejecutar el reporte compatible con la fuente de datos seleccionada.

El flujo es:

1. La página carga los reportes de la fuente mediante `GET /reports?externalDbId=...`.
2. El usuario selecciona una fuente de datos.
3. La página filtra los reportes compatibles con esa fuente.
4. El usuario selecciona un reporte.
5. La página construye los filtros definidos por el reporte.
6. Para los reportes de facturas, ejecuta el endpoint indicado por el catálogo.
7. La respuesta se transforma en filas para la tabla.

Los contratos pertenecen a `@ikxvxn/databi-sharedtypes` y no se duplican localmente.

## Catálogo de reportes

Cuando el usuario selecciona una fuente, el servicio `fetchReports` llama a:

```http
GET /reports?externalDbId=ID_DE_LA_FUENTE
```

La respuesta esperada es `ClientReportsResponse`:

```json
{
  "reports": [
    {
      "key": "invoices",
      "name": "Facturas",
      "endpoint": "/reports/invoices/run",
      "requiredSourceTable": "ItemInventory",
      "filters": [
        {
          "key": "startDate",
          "type": "date",
          "required": true
        },
        {
          "key": "endDate",
          "type": "date",
          "required": true
        }
      ]
    }
  ]
}
```

Cada `ReportDefinition` contiene:

- `key`: identificador técnico del reporte.
- `name`: nombre técnico o clave que puede mapearse a i18n.
- `endpoint`: ruta que debe ejecutarse para ese reporte.
- `requiredSourceTable`: tabla que debe existir en la fuente seleccionada, si aplica.
- `filters`: definición de los filtros que necesita el reporte.

El frontend no contiene una lista local de reportes. El backend es la fuente de verdad y devuelve únicamente los reportes compatibles con la fuente solicitada.

### Catálogo filtrado por fuente

La respuesta de `GET /reports?externalDbId=...` corresponde a la fuente solicitada. El backend resuelve la compatibilidad y devuelve únicamente los reportes disponibles:

```json
{
  "reports": [
    {
      "key": "invoices",
      "requiredSourceTable": "ItemInventory"
    }
  ]
}
```

El frontend ya no compara `requiredSourceTable` localmente. Solo guarda `response.reports` y pasa esa lista directamente al selector:

```ts
fetchReports(selectedSourceId).then((response) => {
  setReports(response.reports);
});
```

La fuente se mantiene en `dataSources`, mientras que `reports` representa exclusivamente los reportes que el backend autorizó para `selectedSourceId`.

## Relación entre fuente y reportes

La página mantiene dos estados independientes:

```ts
const [selectedSourceId, setSelectedSourceId] = useState('');
const [selectedReportKey, setSelectedReportKey] = useState('');
```

`selectedSourceId` identifica la fuente elegida por el usuario. `selectedReportKey` identifica el reporte elegido.

Cuando todavía no hay fuente seleccionada, no se solicita el catálogo y el selector de reportes permanece deshabilitado. Después de seleccionar una fuente, el backend responde con `reports` y esa lista se muestra directamente.

## Cambio de fuente

Al seleccionar una fuente, `handleSourceChange` actualiza la fuente y limpia el reporte anterior:

```ts
const handleSourceChange = (sourceId: string) => {
  setSelectedSourceId(sourceId);
  setSelectedReportKey('');
  setRows([]);
  setCurrentPage(1);
  setSortState(null);
  clearError();
};
```

Se limpia el reporte porque el reporte seleccionado anteriormente puede no estar disponible para la nueva fuente. La fuente no se filtra ni se elimina del dropdown; únicamente cambia la lista de reportes compatibles.

## Selección de reporte

El componente `ReportSelector` recibe:

```tsx
<ReportSelector
  dataSources={dataSources}
  selectedSourceId={selectedSourceId}
  selectedReportKey={selectedReportKey}
  reports={availableReports}
  onSourceChange={handleSourceChange}
  onReportChange={handleReportChange}
/>
```

El componente solo renderiza los dropdowns. La lógica de compatibilidad vive en la página `clientes/page.tsx`.

El reporte seleccionado se obtiene por su key:

```ts
const selectedReport = reports.find((report) => report.key === selectedReportKey);
```

No se asume que el reporte exista. Si no existe, no se ejecuta ninguna petición.

## Filtros de fecha

Las definiciones de filtros vienen desde `selectedReport.filters`. Los controles de fecha se renderizan únicamente cuando el reporte declara filtros de tipo `date`.

El estado interno de los inputs usa temporalmente `YYYY-MM-DD` para facilitar la validación y comparación de fechas:

```text
Estado interno: 2026-03-12
Interfaz:        12/03/2026
Backend:         12-03-2026
```

La interfaz muestra y acepta `DD/MM/YYYY`. Antes de construir la petición, `toBackendDate` convierte el valor interno a `DD-MM-YYYY`.

El backend nunca debe recibir fechas como query parameters ni como `YYYY-MM-DD`.

## Ejecución del reporte de facturas

La página crea un `InvoiceReportRequest` usando el ID de la fuente seleccionada y el endpoint del reporte seleccionado:

```ts
const request: InvoiceReportRequest = {
  externalDbId: selectedSourceId,
  filters: {
    startDate: '12-03-2026',
    endDate: '12-09-2026',
  },
};
```

La ejecución se delega a `runInvoiceReport`:

```ts
runInvoiceReport(selectedReport, request);
```

El servicio usa `report.endpoint`, no una ruta fija:

```http
POST /reports/invoices/run
Content-Type: application/json
```

El cliente HTTP incluye automáticamente:

```ts
credentials: 'include';
```

Por eso la cookie de sesión se envía al backend.

Body enviado:

```json
{
  "externalDbId": "ID_DE_LA_CONEXION",
  "filters": {
    "startDate": "12-03-2026",
    "endDate": "12-09-2026"
  }
}
```

## Respuesta y tabla

La respuesta se interpreta como `InvoiceReportResponse`:

```json
{
  "report": "invoices",
  "data": [
    {
      "customerName": "Cliente ejemplo",
      "subtotal": 100,
      "iva": 13,
      "total": 113
    }
  ],
  "filters": {
    "startDate": "12-03-2026",
    "endDate": "12-09-2026"
  }
}
```

La página guarda `response.data` en `rows`. Después aplica, en este orden:

1. Búsqueda textual sobre cliente y valores numéricos.
2. Ordenamiento por columna.
3. Paginación de 50 filas.
4. Renderizado en `DataTable`.

## Estados de la página

La página maneja estos estados principales:

- Catálogo cargando: `reportsLoading`.
- Datos de fuentes cargando: `dataSourcesLoading`.
- Reporte ejecutándose: `loading`.
- Error HTTP o de red: `error`.
- Sin selección: mensaje inicial.
- Sin resultados: estado vacío.
- Sin coincidencias de búsqueda: estado vacío de búsqueda.

## Errores HTTP

`apiFetch` convierte las respuestas no exitosas en `ApiError` y conserva:

- `status`: código HTTP.
- `message`: mensaje del backend.
- `code`: código compartido de `ReportErrorResponse`, cuando existe.

Los errores se muestran mediante `useErrorHandler` y el componente `TableState`.

Los códigos compartidos esperados son:

- `REPORT_INVALID_REQUEST`: request o filtros inválidos.
- `REPORT_UNAUTHORIZED`: sesión ausente o inválida.
- `REPORT_FORBIDDEN`: falta de permisos o fuente no autorizada.
- `REPORT_NOT_FOUND`: reporte, fuente o tabla inexistente.
- `REPORT_EXECUTION_ERROR`: error durante la ejecución.

## Archivos relacionados

- `src/app/(dashboard)/reportes/clientes/page.tsx`: estado y flujo de la pantalla.
- `src/components/reports/ReportSelector.tsx`: dropdowns de fuente y reporte.
- `src/api/reportServices.ts`: catálogo y ejecución de reportes.
- `src/api/apiClient.ts`: fetch, cookies, headers y errores HTTP.
- `src/hooks/useErrorHandler.ts`: normalización y presentación de errores.
- `src/components/tableViewer/DataTable.tsx`: renderizado de resultados.
- `@ikxvxn/databi-sharedtypes`: contratos compartidos entre frontend y backend.
