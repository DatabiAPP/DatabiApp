# Validación: Seguimiento de sincronización

[Plan](plan.md) · [Requerimientos](requerimientos.md) · [Constitución](../../constitución.md)

## Evidencia y criterios de aceptación

### Injerencia pendiente: configuración avanzada

- [ ] Validar continuidad y errores de importación histórica al deshabilitar tipos, con aislamiento entre empresas y fuentes. Ejecutar criterios existentes y [validación cruzada](../../../../Servidor/docs/2026-12-17-Configuracion-avanzada-empresa/validacion.md); no ejecutado.

- **Prueba automatizada:** [actividad y reintentos](../../tests/dataSourceActivityLog.test.cjs) cubre una entrada por ejecución, conteos actualizados y resultado mixto en el detalle, reintentos secuenciales y reconciliación de errores HTTP con el estado persistido. `node --test tests/featureDocs.test.cjs tests/dataSourceActivityLog.test.cjs` desde Cliente con el build local de SharedTypes `0.0.123`: 8/8 (seis de actividad y dos de documentación).
- **Navegador:** la verificación previa recogida en la especificación de origen reportó que cerrar el modal no detuvo la ejecución, que el historial mostró el resultado parcial con su error por tabla y que el reintento llevó la ejecución al 100 %. No se repitieron esas operaciones durante la fusión.
- **Localización:** la [regresión del historial](../../tests/dataSourceActivityLog.test.cjs) verifica el alias de `Customer`, el mensaje localizado para un fallo HTTP 400 antiguo, la omisión de `unknown` y el uso de la clave canónica al reintentar.
- **Sin aceptación manual registrada:** en un entorno de prueba, dejar que el monitor detecte una ejecución activa, cerrar el modal con **Cerrar y continuar**, esperar el resultado y verificar que aparece un solo aviso y que **Ver detalles** abre la ejecución correcta. El aviso no se observó en la pasada anterior.
