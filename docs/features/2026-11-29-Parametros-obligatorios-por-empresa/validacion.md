# Validación: Visor y parámetros por empresa

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | [Requerimientos](requerimientos.md) | **Validación** | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Validación: Visor de datos y parámetros

### Criterios y evidencia

#### Acceso y carga de ajustes

- [x] La [prueba de autorización](../../../apps/databi-client/tests/createCompanyUser.test.cjs) verifica en jsdom la restauración de sesión, carga en el visor, ausencia de datos sin permiso y errores de autorización, además de skeleton y error del Centro de ajustes. En Windows, `node --test --test-name-pattern='viewer waits|report-only company|viewer displays permission|configuration center' tests\createCompanyUser.test.cjs` pasó 5/5.
- [ ] Inspección visual autenticada de estos estados y anchos: pendiente; la página de navegador disponible redirigió a `/login`.

#### Selectores y selección inicial 2026-12-07

- [x] El [Select compartido](../../../apps/databi-client/src/components/ui/select.tsx) permanece inhabilitado sin items habilitados, incluso con grupos y fragmentos, y se rehabilita al recibir opciones. Los filtros con «Todos» sin opciones reales también se inhabilitan: [pruebas de interacción](../../../apps/databi-client/tests/reportAdvancedFiltersModal.test.cjs).
- [x] El selector nativo de cambio de rol queda inhabilitado cuando no hay alternativas asignables y conserva las restricciones jerárquicas: [pruebas de roles](../../../apps/databi-client/tests/createCompanyUser.test.cjs).
- [x] Listados generales selecciona la primera fuente y tabla al terminar la carga, conserva elecciones manuales y el resultado durante actualizaciones, cambia a una alternativa cuando desaparece la selección e inhabilita controles vacíos. La [prueba del consumidor](../../../apps/databi-client/tests/createCompanyUser.test.cjs) comprueba también que el origen numérico `0` resuelve la misma tabla predeterminada que el selector.
- [x] Se conserva el aviso de registros incompletos hasta recibir un conteo nuevo. En Windows con jsdom y servicios simulados, la ejecución focalizada pasó 9/9; comando y checks de tipos/lint en [validación de Reportes](../2026-11-28-Reportes/validacion.md#selección-automática-2026-12-07).
- [x] `node --test tests\featureDocs.test.cjs` pasó 2/2; el paquete conserva sus tres documentos y todos sus enlaces locales resuelven.
- [ ] **Refrescos constantes y skeletons en Listados generales (pendiente tras actualización de spec):**
  - En pruebas unitarias (jsdom) y navegador autenticado (`1280×800`), confirmar que una revalidación en segundo plano de `fetchDataSources` (sondeo `AppDataSync` cada 30 s o cambio de pestaña `visibilitychange`) con `loadedCompanyId === selectedCompanyId` **no** activa skeletons en `TableSelector`, `totalItems`/`lastSync` ni `DataTable`.
  - Confirmar que volver a una página o tabla ya cacheada (dentro del TTL de 5 min) no despacha `.pending` en `tableViewerSlice` y produce **0 frames de skeleton**.
  - Confirmar que paginar dentro de la misma tabla o guardar cambios en `RowDetailModal` conserva visibles las filas actuales (patrón *keep-previous-data* sin skeleton completo de 50 filas) y mantiene estables `totalItems` y `lastSync`.
  - Confirmar que cambiar de página durante los primeros 500 ms tras abrir una tabla no sufre reinicio involuntario a página 1 por el debounce de búsqueda.
- [ ] **Menú `Poblar tabla` y modal `Columna específica` (validación cruzada con [Data Viewer Parameter Population](../2026-12-22-data-viewer-parameter-population/validacion.md) y [Modales y diálogos](../2026-12-01-Modales-y-dialogos/validacion.md)):**
  - Verificar en navegador autenticado que la tabla principal de Listados generales no muestra barra fija de población ni columna permanente de checkboxes.
  - Verificar que `Más acciones` → `Poblar tabla` expone el submenú `Todas las columnas` (`Descargar plantilla guía`, `Subir plantilla con datos`) y la opción `Columna específica`, y que esta última abre el modal estándar DATABI con controles aprobados por tipo de dato.
- [ ] Verificación visual autenticada (`1280×800` y `390×844`) de **Listados generales** y **Parámetros** tras aplicar la homogeneización:
  - Listados generales (recarga dura y navegación lateral): un solo estado continuo de carga (cero parpadeo `"Selecciona una base de datos y tabla..."`), `Más acciones` estable desde el primer paint, todos los controles de filtro a `h-9` (`36px`) con `DatePicker`/`Select`/`Checkbox`/`Alert` de shadcn, `Ocultar controles`, cero textos hardcodeados y `RowDetailModal` con cierre `Escape`, `<Tabs>` y altura `max-h-[90vh] h-auto`.
  - Parámetros: cero errores de consola Radix (`DialogTitle`) en `ParameterConfigurationModal` y `ParameterModal`, pie fijo en `ParameterModal`, altura adaptativa en `ParameterConfigurationModal`, y en móvil `390×844` sin solapamiento del FAB `Agregar` sobre la paginación y con toggle de filtros móviles operativo.

#### Menús del visor

- [x] La inspección de código confirma tres acciones de columnas con iconos en datos y actividad, y submenús de formato y columnas/filas con iconos en reportes. La [prueba de interacción](../../../apps/databi-client/tests/reportAdvancedFiltersModal.test.cjs) abre submenús con teclado y comprueba foco, selecciones e iconos; su comando y resultado se detallan en [validación de Reportes](../2026-11-28-Reportes/validacion.md#formato-y-escala).
- [x] Menú y foco al cambiar ancho y fijación: `node --test --test-name-pattern='shared column controls keep their menu' tests\dataTable.test.cjs` pasó 1/1 en Windows para el [componente compartido](../../../apps/databi-client/src/components/tableViewer/ColumnSizingMenu.tsx).
- [ ] Inspección visual y de teclado de todos los menús en navegador autenticado: se observó el submenú de reportes y sus iconos, pero una recarga automática y respuestas HTTP 500 impidieron completar el recorrido; los demás visores no se inspeccionaron visualmente.

#### Consulta y tabla

- [x] **Fecha y trabajo innecesario, 2026-12-17:** tres regresiones en [pruebas del visor](../../../apps/databi-client/tests/dataTable.test.cjs) fallaron antes de corregir el hook. Verifican la fecha real durante una página sin caché y al cambiar de tabla o sincronización; una petición ajena sin ocultar filas ni renderizados adicionales; y el refresco de filas sin perder columnas ni solicitar el esquema. También comprueban identidad de columnas al paginar y ausencia de fecha sin selección.
- [x] En Windows, `node --test --test-reporter=spec tests\dataTable.test.cjs tests\reportAdvancedFiltersModal.test.cjs tests\createCompanyUser.test.cjs tests\featureDocs.test.cjs` pasó **125/125** tras estos cambios. `npx tsc --noEmit --incremental false`, ESLint de `useTableViewer.ts`, `tableViewer.ts` y `inicio/page.tsx`, y `git diff --check` pasaron. Persisten las advertencias de React/Radix previamente registradas.
- [x] **Navegador autenticado, fecha:** en Cuenta, antes del cambio desapareció la fecha al ir a una página nueva. Después, con un segundo de demora artificial en la consulta de página 2, conservó `29/06/2026` antes, durante y después de cargar, con 26 encabezados y 50 filas; hubo una sola petición de datos y ninguna de esquema. La fecha corresponde a `2026-06-29T21:19:51.000Z` del catálogo, no al día de consulta.
- [x] **Navegador autenticado, caché y búsqueda:** volver a página 1 no generó peticiones de datos. Buscar `Internet` mantuvo la fecha antes, durante y después de la consulta demorada, conservó 26 encabezados y emitió una sola petición de datos. Se limpió la búsqueda al terminar. No se probó una sincronización real ni una importación de Excel en navegador.
- [x] **Esquema activo y paginación, 2026-12-17:** la [prueba de regresión](../../../apps/databi-client/tests/dataTable.test.cjs) reproduce en jsdom la pérdida de columnas al vencer la caché y recibir otra página; falló antes del cambio y pasó después. También comprueba que la limpieza por capacidad conserva el esquema activo y el límite de 100 entradas.
- [x] En Windows, `node --test --test-reporter=spec tests\dataTable.test.cjs tests\reportAdvancedFiltersModal.test.cjs tests\featureDocs.test.cjs` pasó 80/80; `npx tsc --noEmit --incremental false` y `npx eslint src\store\tableViewerSlice.ts` pasaron. La prueba de permisos focalizada pasó 5/5.
- [x] La ejecución ampliada previa terminó con 110/119. Tras aislar el estado simulado y actualizar los casos de permisos, `node --test --test-reporter=spec tests\createCompanyUser.test.cjs` pasó 42/42 en Windows. La ejecución combinada `node --test --test-reporter=spec tests\dataTable.test.cjs tests\reportAdvancedFiltersModal.test.cjs tests\createCompanyUser.test.cjs tests\featureDocs.test.cjs` pasó 122/122. Persisten advertencias de `act`, descripción de diálogos y la etiqueta `search`.
- [x] **Navegador autenticado:** en Listados generales se restauraron 26 encabezados tras recargar y se mantuvieron 26 encabezados y 50 filas al avanzar de página y al buscar, con el reloj de caché adelantado seis minutos en cada recorrido. Antes del cambio se observó una página con solo la fecha de importación y Acciones pese a tener filas. Se verificó liberar y fijar Acciones antes de reproducir el vencimiento.
- [ ] **Reportes y carga en bucle:** en el listado de clientes se probó una página adicional y una búsqueda sin reproducir la desaparición ni el bucle. No se ha identificado una causa del bloqueo persistente en reportes; estos recorridos no prueban su ausencia en todos los reportes.
- [x] Consulta sin búsqueda, filtros adicionales ni orden: en Windows, `node --import tsx --test tests\tableDataRequiredParameters.test.ts` desde Servidor verificó en MongoDB en memoria el cálculo después del límite, el conteo sin cálculo, la fecha de importación y el cálculo previo cuando hay filtros u orden. Véase la [prueba](../../../apps/databi-server/tests/tableDataRequiredParameters.test.ts).
- [x] Renderizado compartido: la [prueba de tabla](../../../apps/databi-client/tests/dataTable.test.cjs) verifica que una actualización ajena no vuelve a renderizar la tabla cuando las etiquetas booleanas no cambian, y que sí se actualizan cuando cambia su texto.
- [ ] Medir la carga y capacidad de respuesta del visor autenticado con volúmenes representativos y datos reales; no se ejecutó en esta actualización.
- [x] Navegación básica del visor: en navegador local se cargó Cuenta, cambiar de página actualizó las filas y cambiar de empresa limpió la tabla. El selector mostró advertencias de React sin impedir el recorrido. Evidencia registrada el 2026-12-01.
- [x] Caché y paginación de Registros de actividad: las pruebas focalizadas cubren estabilidad durante carga, reutilización de página y exclusión de nombres al cambiar permisos.
- [x] Revisión estática de columnas: DataTable conserva medidas por clave de tabla, distribuye el ancho por tipo, reserva 96 px para Acciones y mantiene la columna como última acción; la medición del ancho disponible ocurre antes del repintado y las columnas ya no animan sus cambios de ancho.
- [x] Ajuste inicial independiente en modal: en Windows, `node --test --test-name-pattern='nested viewer|column sizing updates' tests/dataTable.test.cjs` pasó dos casos; el visor anidado inicia sin ajuste y sus cambios no afectan al contexto de la página.
- [x] Detalle masivo y medición: en Windows, `node --test --test-reporter=spec tests/logsPage.test.cjs tests/dataTable.test.cjs tests/dataSourceActivityLog.test.cjs tests/activityGrantLocalization.test.cjs` pasó 60 casos en jsdom. Incluye paginación, ancho inicial y límite de 32 filas de muestreo. ESLint de `DataTable.tsx` pasó.
- [x] En Windows, `node --test --test-reporter=spec tests/dataTable.test.cjs tests/logsPage.test.cjs` cubre el reparto sin desbordamiento, el caso estrecho, el separador fijo y la medición tras la carga inicial.
- [x] En Chromium, usando el componente real aislado y los estilos locales, los anchos de 1400 y 2300 px no generaron desplazamiento horizontal; a 700 px sí fue necesario y el separador permaneció alineado al desplazar. Se comprobó que la línea ocupa toda la altura del área de tabla, también con una sola fila. La vista completa autenticada no se inspeccionó.
- [ ] Verificar en navegador autenticado filtros, acciones, anchos estrecho/intermedio/amplio, foco y scroll vertical/horizontal. La inspección autenticada sigue pendiente.
- [ ] Verificar que cambiar de fuente mientras una consulta está en curso descarte la respuesta anterior y que editar un parámetro actualice la tabla.
- [ ] Si se modifica el editor de fórmulas, comprobar aceptación y rechazo de expresiones en el editor y en las [pruebas del compilador](../../../apps/databi-server/tests/logicalRuleCompiler.test.ts).
- [ ] Inspeccionar en navegador una carga de datos y confirmar que las filas aparecen con los anchos iniciales ya calculados y no cambian de posición al terminar la medición.

**Ajuste de carga y anchos 2026-12-02:** la revisión estática confirma que la medición del ancho disponible usa el efecto de layout y que se quitó la transición de ancho de las columnas. ESLint enfocado de `DataTable.tsx` pasó. No se ejecutaron pruebas automatizadas ni una inspección visual de este ajuste; el criterio de carga estable sigue pendiente.
- [x] **Revisión documental:** el requisito separa visor genérico, reglas de tipos de reporte y presentación/exportación; los enlaces locales se comprobaron.

## Backend (BE) — Validation: Company-required parameters

### Evidence and acceptance criteria

La evidencia de pruebas siguiente es previa a esta decisión y no se reejecutó para la agrupación bajo Configuración avanzada. Los criterios de injerencia siguen pendientes.

#### Injerencia pendiente: auditoría de configuración empresarial

- [ ] Verificar eventos de cambios efectivos de parámetros obligatorios, permisos por tenant, no-ops y redacción; el [servicio](../../../apps/databi-server/services/companyRequiredParameterService.ts) actualmente no produce evento de actividad al guardar. Ejecutar criterios existentes y [validación cruzada](../2026-12-17-Configuracion-avanzada-empresa/validacion.md); no ejecutado.
- [ ] Verificar la integración del apartado dentro de la misma `Card` de Configuración avanzada sin botones `Guardar configuración` por tabla y con el único botón **`Guardar`**, sin exigir `company_settings:update`: `company_required_parameters:manage` conserva su autoridad exclusiva y acceso, el botón despacha solo secciones/tablas modificadas, maneja fallos parciales sin perder datos guardados ni ediciones fallidas, omite el subtítulo redundante y mantiene los títulos estáticos (`Cliente`, `Artículos`) fuera de skeletons. Esta injerencia y su validación cruzada siguen pendientes.

- **Catalog and configuration:** `Customer` offers 21 parameters and `Items` nine in separate sections. Tables with no eligible defaults are hidden. Bulk selection affects only its own section; saving an empty selection removes its rules.
- **Active company:** in Company Management, switch from company A to B in the dashboard header as a platform owner. Verify that only B's settings can be edited, including when a save from A finishes later. With no active company, no rules are requested or shown.
- **Authorization:** an Admin of company A cannot manage company B without an Admin assignment there. Empresario, Empleado, and Analista cannot use the management API. The owner can manage the target company's rules without receiving its row access. Read-only users can see missing values but cannot edit rows or rules. See the [rule service tests](../../../apps/databi-server/tests/companyRequiredParameterService.test.ts).
- **Notice and pagination:** import five customers, three missing required values. The unfiltered Viewer reports three incomplete rows even with one row per page. The notice action reveals those three records, the final row retains its marker, and row details identify each missing field. The notice disappears only when the count reaches zero.
- **Values and filters:** absent or blank values are incomplete; valid `0` and `false` are populated. Date, search, incomplete-only, and missing-parameter filters must return the correct result and total across pages. See the [value](../../../apps/databi-server/tests/requiredParameterUtils.test.ts) and [Viewer query](../../../apps/databi-server/tests/tableDataRequiredParameters.test.ts) tests.
- **Partial saves and rule changes:** save one of two missing values and verify the row stays incomplete until the second is filled. A new rule flags existing rows without reimporting, while removing all rules clears the warnings. Repeat this flow in an isolated environment before promotion.
- [ ] **Cross-spec validation (Consolidación monetaria — Etapa 1):** verify `amountInBaseCurrency` is read-only on the 6 Stage 1 sales tables, ineligible as a required parameter, deferred after pagination when not filtered/sorted/searched, and distinguishes `null` from `0` in the Data Viewer; see [Currency consolidation validation](../2026-11-28-Consolidacion-monetaria/validacion.md).
