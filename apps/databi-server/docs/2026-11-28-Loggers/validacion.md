# Validación: Registros de actividad — Servidor

[Plan](plan.md) · [Requerimientos](requerimientos.md) · [Validación](validacion.md) · [Constitución](../../constitución.md)

## Criterios y evidencia

### Injerencia pendiente: configuración avanzada y cobertura de empresa

- `node --import tsx --test tests\loggersFeature.test.ts tests\logSafety.test.ts` pasó 45/45, con advertencias en los fallos de escritura diferida simulados. La [validación cruzada](../2026-12-17-Configuracion-avanzada-empresa/validacion.md) completa sigue pendiente.

- [ ] Auditar cambios efectivos de configuración, campos del perfil, parámetros obligatorios y negocios asociados; excluir lecturas de configuración y no-ops, y comprobar permisos, aislamiento y redacción. Se ampliaron los productores en [companyService](../../services/companyService.ts) y [companyRequiredParameterService](../../services/companyRequiredParameterService.ts), pero la validación integral sigue pendiente. Ejecutar criterios existentes y [validación cruzada](../2026-12-17-Configuracion-avanzada-empresa/validacion.md).

- [x] La apertura de fila registra solo la referencia: `getDataRecordReadTarget` proyecta únicamente la clave y no agrega la etiqueta del registro. `node --import tsx --test --test-name-pattern 'advanced activity encrypts sensitive report filters' tests\\loggersFeature.test.ts` (Windows) pasó 1/1; comprueba que el evento no conserva la etiqueta y que la fila actual se reconstruye bajo demanda. No se migraron eventos históricos.
- [x] Reconstrucción de fila: en Windows, `node --import tsx --test --test-name-pattern 'advanced activity encrypts sensitive report filters' tests\loggersFeature.test.ts` pasó 1/1 en [loggersFeature.test.ts](../../tests/loggersFeature.test.ts). Cubre referencias cifradas sin instantánea, permiso denegado, aislamiento por empresa, claves de texto y numéricas, exclusión de campos, alias y claves anidadas de contraseña y token reconocidos, fila ausente, vencimiento y purga de referencias. `npm.cmd run typecheck` pasó tras estos cambios.
- [ ] Probar con integración la tabla antigua ambigua y la revocación durante la sesión. La detección por nombres y patrones no demuestra la ausencia de secretos arbitrarios en texto libre.
- [x] Atribución de inicio de sesión con membresías múltiples: `node --import tsx --test --test-name-pattern 'user activity is stored once in each company' tests\loggersFeature.test.ts` (Windows) verifica un evento en cada compañía con membresía vigente, incluido el acceso fallido, y ninguno en la colección central.
- [x] En Windows, `node --import tsx --test tests/loggersFeature.test.ts tests/logSafety.test.ts tests/dataSourceActivity.test.ts` pasó 36 casos, y `npm run typecheck` pasó. La prueba de importación confirma formato masivo incluso con un solo cambio.
- [x] Revisión de código de esta actualización: el detalle precargado y las páginas siguientes comparten el mismo mapeo de columnas; las etiquetas genéricas repetidas quedan únicas y cada celda usa la etiqueta de su encabezado.
- [x] Una ejecución anterior de `node --import tsx --test tests/loggersFeature.test.ts` (Windows) pasó 27/27 en [loggersFeature.test.ts](../../tests/loggersFeature.test.ts), con cobertura de filtros cifrados, proyección y permisos. Una ejecución posterior dio 26/27, como se indica arriba; el resultado anterior no acredita la suite actual.
- [x] `node --import tsx --test --test-name-pattern 'Admin receives the advanced activity permission' tests/authorization.test.ts` (Windows): 1/1 prueba aprobada en [authorization.test.ts](../../tests/authorization.test.ts); confirma concesión inicial a Admin sin afectar otros permisos.
- [x] `npm.cmd run typecheck` (Windows): pasó tras agregar las importaciones explícitas del productor de eventos de archivos guardados.

- [x] Suite del Servidor: npm.cmd test pasó 256/256 casos el 2026-12-01.
- [x] Registros de actividad: tests/loggersFeature.test.ts pasó 26/26; autorización pasó 22/22 y recuperación de sincronización pasó 4/4. La evidencia cubre persistencia por empresa, redacción, detalles, carga Excel y varias acciones de dominio.
- [x] npm.cmd run typecheck pasó tras los cambios registrados.
- [x] Revisión estática del script heredado: se identificaron las colecciones antiguas y no se ejecutó el script ni se conectó a bases reales.
- [x] Revisión estática registrada: filtros de categoría, fecha, acción y búsqueda se aplican antes del conteo; search se limita a 200 caracteres y excluye nombres cifrados y deltas.
- [x] Revisión estática: encabezados y cambios de fila usan la misma proyección; se conserva el alias no protegido y la etiqueta genérica sustituye nombres protegidos sin permiso.
- [ ] Ejecutar pruebas de integración para cada productor y confirmar fallos, reintentos idempotentes, atribución a cuentas con membresías en varias Compañías y ausencia de copias por negocio.
- [ ] Probar `outcome` changed/rejected en cargas correctas, parciales y fallidas, incluida carga sin cambios aplicados; verificar ausencia de valores sensibles e identificadores crudos de fila en todos esos casos. No se ejecutaron nuevas pruebas focalizadas para esta cobertura ampliada.
- [ ] Validar permisos de detalle, trazas y nombres en respuestas con permisos activados y desactivados.
- [ ] Medir plan de consulta y latencia de lectura, mutación y carga contra MongoDB de prueba.
- [ ] Completar verificación de retención y restauración. No ejecutar migraciones ni scripts de limpieza heredada como parte de esta validación.
- [ ] Verificar exportaciones/previsualizaciones con sesión autenticada y medir consultas/latencia contra MongoDB de prueba; no se ejecutó navegador ni medición en esta actualización.

Revisión de código de la implementación anterior: `LogChange.outcome` se conserva en sanitización, esquema, persistencia y proyección. Los dos productores Excel registran campos rechazados sin valores; las referencias internas de fila se cifran y no se proyectan como IDs, y los rechazos no guardan claves de negocio ni mensajes. Toda carga usa `bulk`, incluso sin deltas; la respuesta inicial incluye un detalle vacío cuando corresponde para que el visor siga disponible. La validación actualizada se registra en los criterios anteriores; no se ejecutaron consultas contra bases reales.
