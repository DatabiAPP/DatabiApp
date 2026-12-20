# Contribuir a DATABI SharedTypes

- Consulta la [constitución](./constitución.md) y el [punto de entrada público](./src/index.ts) antes de cambiar un contrato. Comprueba los consumidores reales en Cliente y Servidor y evita redefinir un contrato en cada capa.
- Publica contratos de entrada y salida, enums y utilidades puras. Los DTO nuevos representan JSON explícito: identificadores como cadenas, fechas ISO cuando se expongan y opcionalidad acorde a cada operación. No introduzcas tipos de persistencia ni dependencias de MongoDB, servicios del Servidor, variables de entorno o globals del navegador. Las reexportaciones legadas se preservan hasta comprobar la migración de sus consumidores.
- Comparte un schema de validación solo si Cliente y Servidor necesitan validar el mismo contrato en ejecución y la dependencia está justificada. Las validaciones visuales y las de contratos distintos no se fusionan por similitud.
- Instala desde la raíz con `pnpm install --frozen-lockfile` y ejecuta `pnpm exec turbo run test --filter=@dyland.blue/databi-sharedtypes`.
- Separa los cambios compatibles de los incompatibles. Indica el impacto en consumidores y documenta cualquier migración coordinada.
- Al cambiar un contrato, comprueba las declaraciones y las respuestas JSON representativas (incluidos campos ausentes y permisos), y valida ambos consumidores con el workspace local.
- Antes de una entrega coordinada, compara la versión del paquete, los manifiestos y los lockfiles de sus consumidores. Reporta las diferencias y los checks realmente ejecutados; no actualices dependencias ni versiones para hacer coincidir los repos sin autorización.
- Este workspace es privado; sus cambios se despliegan junto con las apps sin publicar el paquete.
- Las especificaciones por feature viven en los paquetes enlazados desde la constitución.
