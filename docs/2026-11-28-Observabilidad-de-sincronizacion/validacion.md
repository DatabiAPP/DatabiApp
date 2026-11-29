# Validación: Observabilidad de sincronización

[Plan](plan.md) · [Requerimientos](requerimientos.md) · [Constitución](../../constitución.md)

## Evidencia y criterios de aceptación

- **Fallo parcial y reintento:** [recuperación](../../tests/syncRunRecovery.test.ts) verifica resultados terminales tras una interrupción, conserva las tablas completadas y comprueba que un reintento exitoso conserva el historial sin dejar un error actual. [Actividad](../../tests/dataSourceActivity.test.ts) verifica que una ejecución parcial incluye las tablas fallidas y que cada ejecución cuenta como un elemento del historial.
- **Inserción manual:** [operaciones de inserción](../../tests/bulkInsertOnlyOperations.test.ts) comprueba que los valores solo se escriben si la clave es nueva. **Aislamiento:** [rutas de fuentes](../../routes/externalDbRoutes.ts) revisadas para confirmar permisos de lectura y reintento; esta revisión no sustituye un ensayo de acceso entre empresas con infraestructura real.
- **Ejecución local (9/9):** `node --import $loader --import tsx --test tests/dataSourceActivity.test.ts tests/syncRunRecovery.test.ts tests/bulkInsertOnlyOperations.test.ts` desde Servidor. El loader temporal redirigió solo el alias de SharedTypes al build local `0.0.123` porque la instalación existente era `0.0.113`.
- **Aceptación manual:** en un entorno aislado, interrumpir el worker tras completar una tabla, esperar 60 segundos desde la última señal y consultar la ejecución. Debe cerrar como parcial, conservar la tabla exitosa y mostrar `SYNC_INTERRUPTED` en la inconclusa; no se repitió esta prueba de punta a punta. Para una promoción, comprobar los índices de [ejecuciones e intentos](../../models/syncRunModel.ts) y probar el flujo con ambos repositorios y el contrato fijado en sus lockfiles.
