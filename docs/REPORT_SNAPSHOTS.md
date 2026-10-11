# Archivos descargables de reportes

## Alcance

El sistema genera archivos de reportes en los formatos:

- CSV
- XLSX
- PDF

HTML no forma parte de este flujo.

Los archivos pueden generarse desde una plantilla guardada o directamente
desde la configuración actual del reporte. Antes de generar, el usuario
indica el nombre del archivo. Ese nombre se conserva en el historial y en la
descarga, junto con la fecha y hora de solicitud.

## Configuración de Vercel Blob

El almacenamiento se configura exclusivamente en el backend. Nunca se debe
agregar este token al cliente ni al repositorio.

### Desarrollo local

Agregar al archivo `.env` de `DATABI-Server`:

```env
BLOB_READ_WRITE_TOKEN=token-obtenido-de-vercel-blob
```

El token se obtiene desde el almacenamiento de Vercel Blob asociado al
proyecto. Después de agregarlo, reiniciar el backend para que `dotenv` lo
cargue.

### Vercel

En el proyecto que ejecuta el backend, agregar `BLOB_READ_WRITE_TOKEN` en
**Settings → Environment Variables**. Debe configurarse para el entorno que
se vaya a utilizar, por ejemplo **Preview** y/o **Production**. Después se
debe crear un nuevo deployment.

Si la variable falta, el snapshot se creará inicialmente como `pending` y
terminará en `failed` porque no podrá subir el archivo.

## Flujo técnico

1. El cliente crea un snapshot mediante:
   - `POST /report-templates/snapshots`, con la configuración visible actual.
     Esto garantiza que una plantilla cargada se exporte con los filtros y
     columnas que se muestran en pantalla en ese momento.
2. El backend crea el snapshot en estado `pending`.
3. El backend procesa la exportación de forma asíncrona con `waitUntil`.
4. El archivo se almacena en Vercel Blob.
5. El cliente consulta el historial cada cinco segundos únicamente mientras
   exista un snapshot `pending`.
6. Cuando el estado es `completed`, el cliente descarga usando:
   `GET /report-templates/snapshots/:id/download`.
7. Antes de descargar, el backend valida la sesión y la compañía autorizada.
8. Al eliminar un snapshot, el backend elimina el archivo del blob y el
   registro de la base de datos.

El historial se muestra en el visor de reportes y está limitado a las
compañías disponibles en la sesión del usuario.

## Compatibilidad

Los snapshots nuevos guardan directamente el reporte, fuente, filtros,
columnas visibles, nombre y las secciones de exportación utilizadas para
generarlos. Las secciones son compartidas por **Exportar** y **Guardar
archivo**, por lo que incluyen las mismas filas, agrupaciones, pivotes,
subtotales, resumen y comparaciones que estaban visibles al confirmar.
Los archivos incluyen también los filtros aplicados antes de la tabla de
resultados. Los snapshots antiguos
que todavía solo tienen `templateId` recuperan esa configuración desde la
plantilla asociada antes de procesarse.

## Validación

Backend:

```powershell
npm --prefix ..\DATABI-Server run build
```

Cliente:

```powershell
npm run build
```

Prueba manual mínima:

1. Abrir `/reportes/clientes`.
2. Seleccionar fuente y reporte.
3. Elegir CSV, XLSX o PDF.
4. Pulsar **Generar archivo**.
5. Confirmar que aparece como **En proceso** y luego **Disponible**.
6. Descargarlo desde el historial.
7. Eliminarlo y confirmar que desaparece del historial.
8. Repetir el flujo con una plantilla guardada y sin plantilla guardada.

## Rollback

Para retirar completamente esta funcionalidad:

1. Revertir los cambios del cliente en:
   - `src/api/reportServices.ts`
   - `src/components/reports/ReportViewer.tsx`
   - `src/app/(dashboard)/reportes/clientes/page.tsx`
   - `src/i18n/es.ts`
2. Revertir los cambios del backend en:
   - `models/reportSnapshotModel.ts`
   - `services/reportTemplateService.ts`
   - `controllers/reportTemplateController.ts`
   - `routes/reportTemplateRoutes.ts`
3. Ejecutar los builds de cliente y servidor.
4. Desplegar nuevamente las versiones revertidas.

No eliminar manualmente los registros existentes ni los archivos de Blob
durante el rollback. Si se necesita conservarlos, deben mantenerse hasta
decidir una migración o limpieza separada.


## Símbolos de moneda en las descargas

Las descargas (Excel/PDF del Client, archivos generados en el Server e «Imprimir reporte») muestran `₡` o `$` según la moneda de **cada fila** (`currency`: `CRC` / `USD`; si no se conoce, el importe va sin símbolo).

- Cada columna exportable lleva un `format` opcional (`currency`, `number`, `percent`). Lo define `reportColumnUtils.ts` (Client) y viaja en `exportColumns`/`sections` del snapshot (validado en `schemas/report.ts`).
- **Excel**: los importes siguen siendo números; el símbolo viene del formato de celda (`"₡"#,##0.00`), así se pueden sumar.
- **PDF**: Helvetica no tiene `₡`, por eso se embebe **DejaVu Sans** (licencia libre, `DEJAVU-LICENSE.txt`) solo en las celdas con importes. Client: `public/fonts/DejaVuSans.ttf` (se descarga al exportar; si falla, el PDF usa prefijo `CRC `). Server: `reports/fonts/dejavuSansBase64.ts` (el Server no se empaqueta, por eso va como módulo); se regenera con `scripts/generate-pdf-font.mjs`.
- **CSV** conserva los números crudos (no está en la UI).
- Pruebas: `DATABI-Server/tests/exportFormat.test.ts`.

## Comparación con años anteriores y exportaciones

- Con años de comparación activos, las descargas (Excel/PDF), los archivos generados, su vista previa e **Imprimir reporte** incluyen solo la comparación (totales y filas), igual que la pantalla. Una comparación sin coincidencias permanece vacía: nunca vuelve al reporte original.
- El buscador busca en las columnas visibles de la comparación. Los filtros avanzados se aplican al modo elegido: columnas y parámetros del reporte normal, o campos descriptivos y métricas por año de la comparación. Las condiciones exclusivas de otro modo se conservan, pero no se aplican ni se muestran hasta volver a ese modo.
- La respuesta del Server conserva `filterValues` en cada fila de comparación para filtrar campos originales (incluidos parámetros anidados); la combinación de varios años mantiene esos campos. Los totales se recalculan por moneda con las filas resultantes, sin sumar porcentajes (`filterComparisonRows` en `reportComparisonUtils.ts`). Un porcentaje indefinido no se trata como cero al filtrar.
- El modal ofrece los campos de comparación según los años de su borrador, incluso antes de aplicarlo. Las opciones de agrupación siguen siendo independientes de los campos numéricos de filtrado.
- La impresión envía las mismas `sections` utilizadas por las descargas a `/reports/:reportKey/export-file`. El Server valida ese contrato con Zod, mantiene la comprobación de sesión/acceso y escapa el contenido al generar HTML.
- Los PDF y la impresión dividen una comparación ancha en tablas por importe (Subtotal, IVA, Total), conservando identificadores, años y variaciones. Excel conserva la tabla completa.
- Regresiones: `tests/reportActiveTable.test.ts` en Client; `tests/reportComparison.test.ts` y `tests/exportFormat.test.ts` en Server. Para publicar este cambio se deben desplegar ambos repositorios, sin variables de entorno nuevas.