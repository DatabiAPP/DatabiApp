# Validación: Modales y diálogos

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | [Requerimientos](requerimientos.md) | **Validación** | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Validación: Modales y diálogos — Cliente

### Criterios y evidencia

- [x] En Windows, `node --test --test-reporter=spec tests/logsPage.test.cjs tests/dataTable.test.cjs tests/dataSourceActivityLog.test.cjs tests/activityGrantLocalization.test.cjs` pasó 60 casos en jsdom, incluidos detalles precargados y paginación del modal.
- [x] Revisión estática: el modal reutiliza las dimensiones de SearchableListModalContent y separa el encabezado del cuerpo desplazable.
- [x] Revisión estática: Cliente usa los detalles precargados del listado y conserva solicitudes adicionales para páginas masivas posteriores.
- [x] Revisión estática registrada: los tipos de detalle comparten tarjeta y filas de cambio; las cargas masivas usan DataViewer paginado y el contenido flexible.
- [x] Revisión de código: el encabezado usa el icono específico del recurso en azul, sin tooltip; el icono de recurso de la tarjeta es decorativo y tampoco dispara tooltip. `ActivityResourceLabel` comparte el mayor espaciado del subtítulo.
- [x] Revisión de código: el Cliente conserva la etiqueta recibida si no encuentra una clave para localizar. El Servidor usa la etiqueta genérica para nombres protegidos y la mantiene igual en encabezados y celdas.
- [x] Revisión estática: `ActivityChangeValue` presenta valores y rechazos en cambios puntuales y celdas paginadas; DataViewer se monta para todas las cargas `bulk`, aunque no existan cambios aplicados.
- [x] Revisión de código: todas las cargas ocultan los iconos de fuente, tabla y reporte en sus filas del DataViewer; los iconos del detalle externo se conservan. Los lados de comparación sin valor muestran «-»; los tooltips reutilizan Tooltip y muestran solo «Valor antiguo» o «Nuevo valor».
- [ ] Comprobar título y descripción accesibles, foco inicial, ciclo de foco, teclado, Escape y cierre por clic exterior.
- [ ] Revisar el tamaño, el desplazamiento, la paginación en el pie y los estados de creación, actualización, eliminación y carga Excel en varios anchos con sesión autenticada.
- [ ] Verificar una carga Excel fallida con varios campos rechazados en la misma fila, y cargas con una y varias filas: cada campo debe aparecer como columna en DataViewer.
- [ ] Comparar actualizaciones de parámetros y empresa: mismo layout, icono a la izquierda del campo, valores de peso normal y sin el título redundante «Valor del parámetro».
- [ ] **Injerencia pendiente (`Columna específica`):** verificar que el modal **`Columna específica`** ([Data Viewer Parameter Population](../2026-12-22-data-viewer-parameter-population/validacion.md)) cumple ancho `sm:max-w-4xl`, altura `h-[90vh]`, encabezado y `ModalFooter` fijos, contenedor `flex-1` ocupando el espacio disponible, cero errores Radix `DialogTitle`, cierre con `Escape` y `DataViewerProvider` aislado del visor principal.
- [ ] **Injerencia pendiente (`RowDetailModal` — `Detalle del registro`):** código e invariantes verificados por pruebas unitarias y auditoría el 2026-12-27 (`tsc` 0 errores, `eslint` 0 errores, `audit-ui-invariants.mjs` `0/KLOC`, `eval-skill-competence.mjs` promovido a `referenceCohort`, y `createCompanyUser.test.cjs` `row details list pending parameters...` + `row details place the contact email...` en verde). Falta verificación visual en navegador autenticado (`1280×800` y `390×844`: `StandardModalContent`, **`Editar`** plano sin icono en `ModalFooter` -> `Cancelar` + `Guardar` con `useHasChanges`, `Fecha de importación` en subtítulo y `Parámetros obligatorios pendientes` colapsado por defecto en `ExpandableListItem`). Ver [Visor y parámetros por empresa](../2026-11-29-Parametros-obligatorios-por-empresa/validacion.md).

Evidencia estática registrada: ESLint enfocado de los componentes y la página del detalle pasó; `npm.cmd run typecheck` del Servidor y `npm.cmd run build` de SharedTypes pasaron. El typecheck completo de Cliente conserva dos errores TS2532 reportados en `tests/reportActiveTable.test.ts` (1745 y 1747), ajenos a los archivos del feature. No se ejecutaron pruebas automatizadas ni inspección visual autenticada en esta actualización; la revisión en navegador sigue pendiente.

Para esta corrección, la revisión del panel Problems no reportó errores en los tres archivos de código modificados. No se ejecutaron pruebas ni inspección visual en navegador.
