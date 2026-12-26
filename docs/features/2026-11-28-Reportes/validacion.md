# Validación: Reportes

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | [Requerimientos](requerimientos.md) | **Validación** | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Validación: Reportes, filtros y pivote

### Evidencia y criterios de aceptación

#### Injerencia pendiente: configuración avanzada

- [ ] Verificar exclusiones y agrupaciones, ausencia de artículos deshabilitados y etiquetas monetarias verificables en resultados, errores y estados vacíos. Ejecutar criterios existentes y [validación cruzada](../2026-12-17-Configuracion-avanzada-empresa/validacion.md); no ejecutado.

#### Selección automática 2026-12-07

- [x] Primera fuente al terminar la carga, primer reporte permitido al recibir el catálogo y consulta automática: [prueba del visor](../../../apps/databi-client/tests/reportAdvancedFiltersModal.test.cjs), con APIs simuladas y jsdom.
- [x] Elección manual conservada, actualización sin refetch por metadatos, cambio de fuente, cancelación y descarte de respuestas tardías, y catálogo vacío inhabilitado: la misma prueba verifica selecciones y solicitudes, no solo la presencia de controles.
- [x] En Windows, `node --test --test-name-pattern='shared selects disable|shared filters disable|report viewer automatically|general listings select|Viewer starts unfiltered|report selectors retain|item listing keeps search first|change-role select is disabled|an entrepreneur can only' tests\reportAdvancedFiltersModal.test.cjs tests\createCompanyUser.test.cjs` pasó 9/9. Incluye selectores compartidos, roles y compatibilidad del listado de artículos.
- [x] `npx tsc --noEmit --pretty false` pasó. ESLint de los archivos modificados no encontró errores; mantiene una advertencia preexistente por `getGroupColumnKey` sin usar en la prueba del modal. El detector mecánico de interfaz no encontró incidencias.
- [x] `node --test tests\featureDocs.test.cjs` pasó 2/2; los paquetes de Reportes y Visor contienen exactamente los tres documentos y sus enlaces locales resuelven.
- [ ] La ejecución ampliada que incluía `source revalidation keeps the report` se interrumpió tras superar 120 segundos; no se acredita esa prueba ni la suite completa.
- [ ] **Revalidación silenciosa de fuentes (polling 30 s y `visibilitychange`):** verificar en pruebas unitarias y navegador autenticado que una revalidación en segundo plano de `fetchDataSources` para la empresa ya cargada (`loadedCompanyId === companyId`) no vuelve a mostrar skeletons en `ReportSelector` ni deshabilita controles mientras se consulta un reporte.
- [ ] Navegador autenticado (`1280×800`) en `/reportes`, `/reportes/clientes` y `/reportes/articulos`: confirmar carga continua sin flashes de `"No hay fuentes con la tabla requerida"` ni `"Seleccione una base de datos y reporte para continuar"`, alineación exacta (`delta = 0px`) de `Moneda` con `Periodo de tiempo` y fechas, `DatePicker` compartido `h-9`, `<ToggleGroup>` en comparación, breadcrumb `"Artículos"`, `"Código artículo"` con tilde, tipos de artículo traducidos, `aria-label` correcto en paginación de artículos, ausencia de la errata `"según de un campo"` y badge claro en tarjetas deshabilitadas de `/reportes`.

#### Redistribución documental

- [x] Revisión estática de la matriz de responsabilidades en [requerimientos](requerimientos.md) y contraste con Tipos de reportes, Visor y parámetros y Plantillas y exportación. Se corrigieron los enlaces a los paquetes de Servidor y SharedTypes.

#### Formato y escala

- [x] Decimales, paréntesis y escala independientes, importes, cantidades, porcentajes, pivote y valores originales: la [prueba de formato](../../../apps/databi-client/tests/reportActiveTable.test.ts) pasó 2/2 en Windows con `node --test-name-pattern='la escala cambia importes|el formato de cifras' -e "require('ts-node').register({transpileOnly:true,compilerOptions:{module:'CommonJS',moduleResolution:'node',jsx:'react-jsx'}});require('tsconfig-paths').register({baseUrl:process.cwd(),paths:{'@/*':['src/*']}});require('./tests/reportActiveTable.test.ts')"`.
- [x] Menús y persistencia: la [prueba de interacción](../../../apps/databi-client/tests/reportAdvancedFiltersModal.test.cjs), en jsdom con servicios simulados, cubre indicadores [K]/[M], selección a la derecha, iconos, retorno a unidades, foco y solicitud de impresión; también comprueba cambios rápidos habilitados, guardado en orden, errores y aislamiento de fuente. En Windows, `node --test --test-name-pattern='report preferences accept rapid|failed scale save|pending scale save stays|source revalidation keeps the report' tests\reportAdvancedFiltersModal.test.cjs` pasó 4/4. ESLint enfocado no encontró errores; señaló una variable sin usar preexistente en la prueba. `npx tsc --noEmit --pretty false` pasó.
- [ ] Navegador autenticado: quedan por contrastar el guardado sin bloqueo, los indicadores con datos reales y la impresión/PDF/Excel. Se observaron menú y submenú, pero recargas automáticas, respuestas HTTP 500 y la ausencia de fuentes compatibles impidieron completar el recorrido.

#### Reportes, filtros y carga

- [x] El [estándar integral](requerimientos.md#estándar-integral-para-reportes) enlaza el servicio y visor existentes del cliente. Cambio documental: no se modificó ni volvió a ejecutar código de la interfaz.
- [x] La inspección de [ReportViewer](../../../apps/databi-client/src/components/reports/ReportViewer.tsx) confirma que consume las mismas capacidades para cualquier clave de reporte. `npx tsc --noEmit --pretty false` y las dos pruebas enfocadas de controles/columnas en jsdom pasaron; la declaración de los tres reportes se verificó con la [suite de Servidor](../../../apps/databi-server/tests/reportRegistry.test.ts).
- [x] Encabezados de los tres reportes: la [prueba del consumidor](../../../apps/databi-client/tests/reportActiveTable.test.ts) aplica `mapReportAliases` al catálogo y confirma los nombres solicitados. En Windows pasó 1/1 con `node --test-name-pattern='No Ventas y Facturación Pagos localizan' -e "require('ts-node').register({transpileOnly:true,compilerOptions:{module:'CommonJS',moduleResolution:'node',jsx:'react-jsx'}});require('tsconfig-paths').register({baseUrl:process.cwd(),paths:{'@/*':['src/*']}});require('./tests/reportActiveTable.test.ts')"`; el typecheck posterior también pasó.
- [ ] No Ventas y Facturación-Pagos en navegador autenticado: no ejecutados; no se acredita un resultado de la fuente real.

- [x] Listado de artículos: en Windows, `node --test --test-name-pattern="item listing keeps search first|source revalidation keeps the report" tests\reportAdvancedFiltersModal.test.cjs` pasó 2/2 en jsdom: búsqueda primero, columnas adicionales y ausencia de totales, pivote y ranking. La [prueba de columnas](../../../apps/databi-client/tests/reportActiveTable.test.ts), ejecutada con ts-node y el selector `listado de artículos|listado de clientes muestra`, pasó 2/2; incluye compatibilidad con catálogos sin la nueva marca. `npx tsc --noEmit --pretty false` pasó.
- [ ] Verificar el listado y el layout responsive en navegador autenticado; no se ejecutó en esta actualización.
- [x] Carga y exportación diferida: en Windows, `node --test --test-name-pattern="source revalidation|category values are selectable|between filters|adding a condition" tests\reportAdvancedFiltersModal.test.cjs` pasó cuatro casos en jsdom. La [prueba](../../../apps/databi-client/tests/reportAdvancedFiltersModal.test.cjs) verifica 50 filas visibles de 120, ninguna tabla completa ni preparación de exportación antes de solicitarlas, las 120 filas durante `beforeprint`, su desmontaje en `afterprint` y la impresión del reporte con todas las filas.
- [x] En Windows, `node --import tsx --test tests\reportRegistry.test.ts tests\reportComparison.test.ts` desde Servidor pasó 37 casos, incluida la reutilización de filas sin filtros y la preservación de totales. El typecheck del cliente y `npm run typecheck` del servidor pasaron.
- [ ] Verificar impresión nativa y latencia de carga con datos representativos en navegador autenticado; no se ejecutó en esta actualización. La descarga inicial sigue esperando el resultado completo: no hay carga progresiva de filas en segundo plano.
- [x] Los filtros y opciones mantienen su resultado con campos anidados, condiciones combinadas, valores vacíos y comparación; las [pruebas](../../../apps/databi-client/tests/reportActiveTable.test.ts) focalizadas pasaron en Node 22 en Windows. Las pruebas de interacción de filtros y revalidación de fuente también pasaron en jsdom.
- [ ] Suite completa: en la ejecución de `reportActiveTable.test.ts` pasaron 56 de 58 casos; fallaron dos pruebas de alias ajenas a filtros. La ejecución conjunta de tabla y modal se interrumpió por un ciclo de actualizaciones y mostró además una expectativa de transición de columnas que no coincide con la implementación vigente.
- [x] Medición local sintética, mediana de cinco ejecuciones sobre 100.000 filas, comparada con la versión anterior: filtro numérico con búsqueda 74,92 → 11,91 ms y obtención de opciones 14,04 → 4,56 ms. No representa tiempos de red ni de renderizado.
- [ ] Medir en navegador autenticado la respuesta de los filtros, agrupaciones y pivotes con volúmenes representativos. El reporte aún carga y procesa sus filas en el cliente; estas optimizaciones no garantizan ausencia de bloqueos para cualquier volumen.
- [ ] Confirmar en ReportViewer que «Seleccione filtros» presenta Buscar como primera fila expansible, con Filtros avanzados y Limpiar filtros a su derecha, y distribuye período, fechas y moneda en filas adaptables.
- [ ] Confirmar visualmente que el subtítulo, la fila de búsqueda/acciones y los grupos de filtros secundarios mantienen una separación vertical clara, también cuando los filtros ocupan más de una fila.
- [ ] Confirmar visualmente en anchos estrecho, intermedio y amplio que el último control de una fila incompleta aprovecha el espacio libre y que el orden de tabulación sigue el orden visual.
- **Pruebas locales:** se ejecutó `node --test --experimental-strip-types --experimental-specifier-resolution=node tests/*.test.cjs`: 68 de 74 casos pasaron, incluidos casos de filtros y agrupación por provincia. Los seis fallos impiden dar por aprobada la suite.
- **Confirmado en navegador local:** Reportes → Clientes muestra un catálogo al elegir una fuente compatible. `Listado de clientes` devolvió filas; una búsqueda sin coincidencias dejó la tabla sin filas y mostró «No hay resultados para los filtros aplicados». En otra empresa, el selector indicó que no había fuentes con la tabla requerida.
- **No ejecutado:** contraste de totales, comparación de periodos ni validación integral del pivote.
- **Ajuste de layout 2026-12-01:** ESLint enfocado pasó para `ReportViewer.tsx`. La revisión estática confirma que Buscar va primero y que las fechas, período y moneda quedan debajo; el recorrido responsive autenticado sigue pendiente porque el navegador compartido está en `/login`. No se ejecutaron pruebas automatizadas.
- **Espaciado y layout 2026-12-02:** ESLint enfocado de `ReportViewer.tsx` pasó. La revisión del código confirma separación vertical entre el subtítulo, la fila de búsqueda/acciones y los filtros secundarios, junto con el orden acordado. No se ejecutaron pruebas automatizadas; la inspección visual responsive autenticada sigue pendiente.

## Backend (BE) — Validación: API y reglas de reportes

### Evidencia y criterios de aceptación

#### Injerencia pendiente: configuración avanzada

- [ ] Contrastar todos los reportes afectados, moneda base, exclusiones, cálculos QB frente a propios y joins por tipo de artículo; conservar criterios existentes mientras se resuelven sus conflictos. Ejecutar además la [validación cruzada](../2026-12-17-Configuracion-avanzada-empresa/validacion.md); no ejecutado.
- [ ] **Injerencia Etapa 1 (Consolidación monetaria):** validar que reportes y `tableDataService` comparten la misma regla de valoración (`sourceHomeCurrency === baseCurrency`, `consolidatedCustomer` activo e inactivo, `SalesReceipt` y `unsupported` en discrepancia); ver [validación de Consolidación monetaria](../2026-11-28-Consolidacion-monetaria/validacion.md).

#### Redistribución documental

- [x] Revisión estática de la matriz de responsabilidades en [requerimientos](requerimientos.md) y contraste con los specs de tipos, moneda, plantillas y cliente. Los enlaces locales del paquete siguen resolviendo.

#### Formato, escala y preferencias

- [x] En Windows, `node --import tsx --test tests\exportFormat.test.ts tests\userViewPreference.test.ts` pasó 32/32. Las [pruebas de exportación](../../../apps/databi-server/tests/exportFormat.test.ts) y [preferencias](../../../apps/databi-server/tests/userViewPreference.test.ts) cubren los cuatro formatos, escala y leyenda, cantidades y porcentajes, aislamiento, restablecimiento de columnas y contratos. Incluyen generación y descarga simulada de PDF y Excel con escala, valores numéricos originales en Excel y `whole-accounting`. Los formatos de miles y millones se contrastaron también con `xlsx.SSF`; el registro diferido emitió advertencias en el entorno simulado.
- [x] `node --import tsx --test tests\reportRegistry.test.ts` pasó 24/24 en Windows tras declarar la cantidad de inventario como número. `npm run typecheck` pasó.
- [ ] Comprobación visual de impresión y archivos generados desde una sesión autenticada: no ejecutada.

#### Reglas y catálogo

- [x] Estándar integral: revisión de [contrato compartido](../../../packages/sharedtypes/src/reports.ts), [registro](../../../apps/databi-server/reports/reportRegistry.ts), [servicio](../../../apps/databi-server/services/reportService.ts), [estrategia](../../../apps/databi-server/reports/strategies/billingPaymentsByCustomerReportStrategy.ts) y [servicio del cliente](../../../apps/databi-client/src/api/reportServices.ts). La especificación distingue criterios para nuevos cambios de evidencia de los reportes existentes.
- [x] Composite, overrides y preservación de indicadores: en Windows, `node --import tsx --test tests\reportRegistry.test.ts tests\logicalRuleCompiler.test.ts tests\indicatorQueryService.test.ts` pasó 42/42 con MongoDB local. Las [pruebas](../../../apps/databi-server/tests/indicatorQueryService.test.ts) cubren overrides en las tres tablas de facturación y pagos, crédito USD con equivalente CRC sin tasa, crédito no recuperable con parcial y los consumidores anteriores por moneda. El [compilador](../../../apps/databi-server/tests/logicalRuleCompiler.test.ts) cubre paréntesis, signos y operandos repetidos y rechaza productos en la descomposición aditiva.
- [x] Fuente seleccionada y ayuda: `node --import tsx --test --test-name-pattern="legacy seller scope" tests\authorization.test.ts` pasó 1/1 con MongoDB local. La [prueba](../../../apps/databi-server/tests/authorization.test.ts) comprueba que una tabla de pagos en otra fuente no habilita el reporte y que el catálogo incorpora el override de recibos en la fuente seleccionada. Hubo advertencias de escritura diferida de logs en el entorno de prueba.
- [x] `npm run typecheck` pasó en Servidor tras el refactor.
- [ ] Fuente real y navegador autenticado para el estándar y Facturación-Pagos: no ejecutados; no se ha contrastado la sincronización de pagos ni las cifras reales.
- [x] No Ventas: `node --import tsx --test --test-name-pattern="No Ventas|Facturación Pagos|articulos sin ventas agrupa" tests\indicatorQueryService.test.ts` pasó 3/3 en Windows con MongoDB local. La [prueba](../../../apps/databi-server/tests/indicatorQueryService.test.ts) cubre valores Activo/Sí/Si, uso de IsActive solo cuando activeAnalysis está vacío, valores inactivos, inventario positivo, límites del período, recibos con referencias por nombre, monto con impuestos, suma de cantidades y compras futuras excluidas. Clientes sin operaciones y cantidades ausentes/inválidas conservan valores nulos. Mantiene una consulta de actividad por tabla de líneas y el agrupamiento antes del lookup.
- [x] Capacidades y columnas: `node --import tsx --test tests\reportRegistry.test.ts` pasó 24/24. El catálogo conserva período y desactiva totales, pivote y ranking para los tres reportes. `npm run typecheck` pasó.
- [x] Diagnóstico puntual Facturación-Pagos: la prueba anterior reproduce el error sin tabla de pagos y calcula 113 facturados, 56,5 pagados y tasa 50% con ReceivePayment configurada.
- [x] Facturación-Pagos: `npm run test:indicators` pasó 6/6 en Windows con MongoDB local. La [prueba focalizada](../../../apps/databi-server/tests/indicatorQueryService.test.ts) confirma periodo inclusivo, facturas, recibos y notas de crédito valorados en CRC, resta de notas, agrupación de dos clientes en un consolidado, pago independiente de factura anterior, fila con solo pagos, tasa nula con facturación cero o conversión ausente y exclusión de pagos fuera del periodo.
- [x] Catálogo Facturación-Pagos: `node --import tsx --test tests\reportRegistry.test.ts` pasó 24/24; el reporte se oculta si no existe una tabla de pagos, se publica con `Invoice` + `ReceivePayment`/`Payment`/`CustomerPayment`, conserva el periodo y oculta totales, pivote y ranking.
- [ ] Recorrido visual posterior al ajuste de No Ventas: la página autenticada devolvió errores HTTP 500 al recargar y no permitió seleccionar la fuente; no se pudo confirmar el resultado con los datos reales. Antes del ajuste, se observó «Si» en el filtro de artículos y Activo Análisis vacío en los primeros 50 clientes visibles.
- [ ] Fuente real de Facturación-Pagos: no inspeccionada; falta confirmar el conjunto de tablas y campos de pagos de la conexión autenticada.

- [x] El catálogo de artículos declara ocho columnas iniciales, expone campos y parámetros sin duplicados y excluye configuración: `node --import tsx --test tests\reportRegistry.test.ts` pasó 23/23 en Windows; véase la [prueba](../../../apps/databi-server/tests/reportRegistry.test.ts).
- [x] Precio público y cantidad total usan las reglas y sus overrides: `node --import tsx --test --test-name-pattern="listado de artículos calcula" tests\indicatorQueryService.test.ts` pasó 1/1 con MongoDB local de prueba; véase la [prueba](../../../apps/databi-server/tests/indicatorQueryService.test.ts). `npm run typecheck` pasó.
- [ ] Contrastar los datos del listado y exportaciones en navegador autenticado; no se ejecutó en esta actualización.
- **Pruebas locales:** `npm test` pasó (203/203), incluidos catálogo, comparación, fechas, permisos y formatos. `npm run test:indicators` no quedó en verde (1/2).
- **Confirmado en navegador local:** la fuente elegida mostró el catálogo QuickBooks Desktop y `Listado de clientes` devolvió filas. Una búsqueda sin coincidencias mostró el estado vacío en la interfaz; no acredita el comportamiento de todas las estrategias de servidor.
- **No ejecutado en navegador:** contrastar resultados de detalle y totales con archivos exportados o probar una comparación de periodos.
