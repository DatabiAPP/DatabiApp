# Validación: Observabilidad de sincronización

[Plan](plan.md) · [Requerimientos](requerimientos.md) · [Constitución](../../constitución.md)

## Evidencia y criterios de aceptación

La evidencia histórica de esta página no se reejecutó para la decisión de moneda por fuente; no cierra los criterios de injerencia añadidos.

### Injerencia pendiente: configuración avanzada

- [ ] Validar moneda base por empresa y moneda local configurable por conexión; conservar importación histórica y datos previos, mantener Online deshabilitado y respetar metadata detectada ya persistida. La detección automática no está implementada. Ejecutar criterios existentes y [validación cruzada](../2026-12-17-Configuracion-avanzada-empresa/validacion.md); no ejecutado.
- [ ] Validar que el servidor resuelve la moneda y aplica CRC solo como default, conservando declaraciones; cualquier guardado manual permanece independiente de la creación y no debe borrar la fuente si falla.
- [ ] Validar moneda local por fuente: edición con `data_source:update` sin permiso empresarial, fuente/tenant real, denegación entre tenants, preservación de datos previos y de otras conexiones, revisión optimista y rechazo obsoleto. Confirmar diferencia con base empresarial, confirmación/cancelación y repetición de la confirmación si cambió el valor. No ejecutado para esta decisión.
- [ ] Verificar CRC predeterminado si no hay declaración ni metadata verificable, sin presentarlo como detectado; cubrir prioridad de valores existentes, compatibilidad del modo legado y sincronización en curso.
- [ ] Verificar en navegador el selector dentro de la sección de conexión y los errores/estados de edición; no ejecutado en esta actualización documental. Ejecutar también los criterios existentes de este paquete y la matriz de [Configuración avanzada](../2026-12-17-Configuracion-avanzada-empresa/validacion.md).

- **Fallo parcial y reintento:** [recuperación](../../tests/syncRunRecovery.test.ts) verifica resultados terminales tras una interrupción, conserva las tablas completadas y comprueba que un reintento exitoso conserva el historial sin dejar un error actual. [Actividad](../../tests/dataSourceActivity.test.ts) verifica que una ejecución parcial incluye las tablas fallidas y que cada ejecución cuenta como un elemento del historial.
- **Inserción manual:** [operaciones de inserción](../../tests/bulkInsertOnlyOperations.test.ts) comprueba que los valores solo se escriben si la clave es nueva. **Aislamiento:** [rutas de fuentes](../../routes/externalDbRoutes.ts) revisadas para confirmar permisos de lectura y reintento; esta revisión no sustituye un ensayo de acceso entre empresas con infraestructura real.
- **Ejecución local (9/9):** `node --import $loader --import tsx --test tests/dataSourceActivity.test.ts tests/syncRunRecovery.test.ts tests/bulkInsertOnlyOperations.test.ts` desde Servidor. El loader temporal redirigió solo el alias de SharedTypes al build local `0.0.123` porque la instalación existente era `0.0.113`.
- **Aceptación manual:** en un entorno aislado, interrumpir el worker tras completar una tabla, esperar 60 segundos desde la última señal y consultar la ejecución. Debe cerrar como parcial, conservar la tabla exitosa y mostrar `SYNC_INTERRUPTED` en la inconclusa; no se repitió esta prueba de punta a punta. Para una promoción, comprobar los índices de [ejecuciones e intentos](../../models/syncRunModel.ts) y probar el flujo con ambos repositorios y el contrato fijado en sus lockfiles.
