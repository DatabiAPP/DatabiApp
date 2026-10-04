# Migración temporal de `pivotable`

## Estado temporal

El servidor define temporalmente sus tipos extendidos de reportes en
[`reports/reportTypes.ts`](../reports/reportTypes.ts). La propiedad opcional
`pivotable` se mantiene allí para que el servidor pueda desplegarse usando la
versión publicada `0.0.95` de `@ikxvxn/databi-sharedtypes`.

Esta extensión no cambia el formato JSON: `pivotable` continúa siendo una
propiedad opcional de las definiciones de columnas y parámetros.

## Cuando `sharedtypes` esté publicado

1. Publicar una nueva versión de `@ikxvxn/databi-sharedtypes` que incluya:
   - `ReportColumnDefinition.pivotable?: boolean`
   - `ReportParameterDefinition.pivotable?: boolean`
2. Actualizar la dependencia del servidor y del cliente desde `^0.0.95` o
   `file:../databi-sharedtypes` a la nueva versión publicada.
3. Ejecutar `npm install` en ambos repositorios para regenerar los locks.
4. En `DATABI-Server/reports/reportTypes.ts`:
   - eliminar `ServerReportColumnDefinition`;
   - eliminar `ServerReportParameterDefinition`;
   - restaurar el uso directo de `ReportDefinition` compartido;
   - eliminar las redefiniciones locales de `pivotable`.
5. En `services/reportService.ts`, importar
   `ReportParameterDefinition` desde `@ikxvxn/databi-sharedtypes`.
6. Ejecutar `npm run typecheck` y `npm run build` en el servidor.

## Validación

La respuesta del catálogo debe continuar incluyendo `pivotable: true` para
parámetros categóricos y omitiéndolo para tipos numéricos, booleanos y fechas.
