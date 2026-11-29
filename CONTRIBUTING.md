# Contribuir a DATABI SharedTypes

- Consulta la [constitución](./constitución.md) y el [punto de entrada público](./src/index.ts) antes de cambiar un contrato. Comprueba los consumidores reales en Cliente y Servidor y evita redefinir un contrato en cada capa.
- Instala con `npm ci`; ejecuta `npm run build` y después `node --test tests/itemsTableSchema.test.cjs tests/reports.test.cjs` para las áreas afectadas.
- Separa los cambios compatibles de los incompatibles. Indica el impacto en consumidores y documenta cualquier migración coordinada.
- Antes de una entrega coordinada, compara la versión del paquete, los manifiestos y los lockfiles de sus consumidores. Reporta las diferencias y los checks realmente ejecutados; no actualices dependencias ni versiones para hacer coincidir los repos sin autorización.
- `npm run release` publica el paquete. No se usa para comprobar cambios ni sin autorización explícita.
- Las especificaciones por feature viven en los paquetes enlazados desde la constitución.
