# Contribuir a DATABI SharedTypes

- Consulta la [constitución](./constitución.md) y el [punto de entrada público](./src/index.ts) antes de cambiar un contrato. Comprueba los consumidores reales en Cliente y Servidor y evita redefinir un contrato en cada capa.
- Publica contratos de entrada y salida, enums y utilidades puras. Los DTO nuevos representan JSON explícito: identificadores como cadenas, fechas ISO cuando se expongan y opcionalidad acorde a cada operación. No introduzcas tipos de persistencia ni dependencias de MongoDB, servicios del Servidor, variables de entorno o globals del navegador. Las reexportaciones legadas se preservan hasta comprobar la migración de sus consumidores.
- Comparte un schema de validación solo si Cliente y Servidor necesitan validar el mismo contrato en ejecución y la dependencia está justificada. Las validaciones visuales y las de contratos distintos no se fusionan por similitud.
- Instala con `npm ci`; ejecuta `npm run build` y después `node --test tests/itemsTableSchema.test.cjs tests/reports.test.cjs` para las áreas afectadas.
- Separa los cambios compatibles de los incompatibles. Indica el impacto en consumidores y documenta cualquier migración coordinada.
- Antes de publicar un cambio de contrato, comprueba las declaraciones y las respuestas JSON representativas (incluidos campos ausentes y permisos), y valida ambos consumidores con el paquete candidato.
- Antes de una entrega coordinada, compara la versión del paquete, los manifiestos y los lockfiles de sus consumidores. Reporta las diferencias y los checks realmente ejecutados; no actualices dependencias ni versiones para hacer coincidir los repos sin autorización.
- `npm run release` publica el paquete. No se usa para comprobar cambios ni sin autorización explícita.
- Las especificaciones por feature viven en los paquetes enlazados desde la constitución.
