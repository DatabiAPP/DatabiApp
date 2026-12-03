# Validación: Registros de actividad — Servidor

[Plan](plan.md) · [Requerimientos](requerimientos.md) · [Validación](validacion.md) · [Constitución](../../constitución.md)

## Criterios y evidencia

- [x] En Windows, `node --import tsx --test tests/loggersFeature.test.ts tests/logSafety.test.ts tests/dataSourceActivity.test.ts` pasó 36 casos, y `npm run typecheck` pasó. La prueba de importación confirma formato masivo incluso con un solo cambio.
- [x] Revisión de código de esta actualización: el detalle precargado y las páginas siguientes comparten el mismo mapeo de columnas; las etiquetas genéricas repetidas quedan únicas y cada celda usa la etiqueta de su encabezado.

- [x] Suite del Servidor: npm.cmd test pasó 256/256 casos el 2026-12-01.
- [x] Registros de actividad: tests/loggersFeature.test.ts pasó 26/26; autorización pasó 22/22 y recuperación de sincronización pasó 4/4. La evidencia cubre persistencia por empresa, redacción, detalles, carga Excel y varias acciones de dominio.
- [x] npm.cmd run typecheck pasó tras los cambios registrados.
- [x] Revisión estática del script heredado: se identificaron las colecciones antiguas y no se ejecutó el script ni se conectó a bases reales.
- [x] Revisión estática registrada: filtros de categoría, fecha, acción y búsqueda se aplican antes del conteo; search se limita a 200 caracteres y excluye nombres cifrados y deltas.
- [x] Revisión estática: encabezados y cambios de fila usan la misma proyección; se conserva el alias no protegido y la etiqueta genérica sustituye nombres protegidos sin permiso.
- [ ] Ejecutar pruebas de integración para cada productor y confirmar fallos, reintentos idempotentes, atribución a cuentas con membresías en varias Compañías y ausencia de copias por negocio.
- [ ] Probar outcome changed/rejected en cargas correctas, parciales y fallidas, incluida carga sin cambios aplicados; verificar ausencia de valores sensibles e identificadores crudos de fila. La última evidencia indica que las pruebas no se ejecutaron después de esta ampliación.
- [ ] Validar permisos de detalle, trazas y nombres en respuestas con permisos activados y desactivados.
- [ ] Medir plan de consulta y latencia de lectura, mutación y carga contra MongoDB de prueba.
- [ ] Completar verificación de retención y restauración. No ejecutar migraciones ni scripts de limpieza heredada como parte de esta validación.

Revisión de código de esta actualización: `LogChange.outcome` se conserva en sanitización, esquema, persistencia y proyección. Los dos productores Excel registran campos rechazados sin valores; las referencias internas de fila se cifran y no se proyectan como IDs, y los rechazos no guardan claves de negocio ni mensajes. Toda carga usa `bulk`, incluso sin deltas; la respuesta inicial incluye un detalle vacío cuando corresponde para que el visor siga disponible. `npm.cmd run typecheck` pasó. No se ejecutaron pruebas automatizadas ni consultas contra bases reales; quedan pendientes las verificaciones de la lista.
