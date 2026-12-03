# Validación: Registros de actividad — SharedTypes

[Plan](plan.md) · [Requerimientos](requerimientos.md) · [Validación](validacion.md) · [Constitución](../../constitución.md)

## Criterios y evidencia

- [x] Build y pruebas del paquete: npm.cmd test pasó 14/14 pruebas el 2026-12-01; el comando compila las declaraciones TypeScript y ejecuta la suite del paquete.
- [x] Revisión del paquete candidato: npm.cmd pack --dry-run --json generó 0.0.128; Cliente y Servidor fijaron esa versión en manifiestos y lockfiles.
- [x] Revisión estática registrada: los DTO incluyen filtros opcionales, detalles precargados y outcome opcional para cambios de cargas Excel.
- [x] `npm.cmd run build` pasó después de alinear la fuente TypeScript con el paquete candidato instalado.
- [ ] Publicar 0.0.128 y validar una instalación limpia desde el registro. La consulta registrada devolvió E404 y npm no tenía sesión autenticada; no se publicó.
- [ ] Validar en ambos consumidores los DTO autorizados y no autorizados, incluida búsqueda, referencias sin IDs y cargas Excel fallidas. Las pruebas de consumidores se ejecutaron contra el candidato local, no contra una instalación limpia.

No se ejecutaron pruebas ni se publicó el paquete durante esta actualización documental.

- [x] `npm.cmd run build` y `node --test tests\loggers.test.mjs` (Windows): compilación correcta y cuatro pruebas aprobadas, incluida la cobertura del vocabulario compartido.
- [ ] Publicar y adoptar una versión que incluya `getAuthorizationTexts`; Cliente se verificó con un enlace local, no con una instalación limpia del registro.
