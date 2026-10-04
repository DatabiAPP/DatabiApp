# Migración temporal de `pivotable`

El cliente define temporalmente las extensiones de `pivotable` en
[`src/api/reportServices.ts`](../src/api/reportServices.ts), mientras consume
la versión publicada `0.0.95` de `@ikxvxn/databi-sharedtypes`.

Esto permite desplegar el proyecto de forma independiente en Vercel, sin
depender de una carpeta hermana `../databi-sharedtypes`.

## Migración posterior

Cuando se publique una versión de shared types que incluya `pivotable`:

1. Cambiar la dependencia de `^0.0.95` a la nueva versión publicada.
2. Ejecutar `npm install` para regenerar `package-lock.json`.
3. Eliminar de `src/api/reportServices.ts`:
   - `ReportColumnDefinition`;
   - `ReportParameterDefinition`;
   - `ReportDefinition`;
   - `ClientReportsResponse` locales.
4. Restaurar los imports y exports correspondientes desde
   `@ikxvxn/databi-sharedtypes`.
5. Mantener los imports internos apuntando a `@/api/reportServices` o migrarlos
   todos al paquete compartido de forma consistente.
6. Ejecutar `npm run lint`, `npx tsc --noEmit` y `npm run build`.

El servidor debe realizar la migración equivalente siguiendo su propia
documentación en
[`DATABI-Server/docs/SHARED_TYPES_PIVOTABLE_MIGRATION.md`](../../DATABI-Server/docs/SHARED_TYPES_PIVOTABLE_MIGRATION.md).
