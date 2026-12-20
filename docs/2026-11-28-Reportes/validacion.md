# Validación: Reportes, filtros y pivote

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Evidencia y criterios de aceptación

### Injerencia pendiente: configuración avanzada

- [ ] Verificar exclusiones y agrupaciones, ausencia de artículos deshabilitados y etiquetas monetarias verificables en resultados, errores y estados vacíos. Ejecutar criterios existentes y [validación cruzada](../../../../Servidor/docs/2026-12-17-Configuracion-avanzada-empresa/validacion.md); no ejecutado.

### Selección automática 2026-12-07

- [x] Primera fuente al terminar la carga, primer reporte permitido al recibir el catálogo y consulta automática: [prueba del visor](../../tests/reportAdvancedFiltersModal.test.cjs), con APIs simuladas y jsdom.
- [x] Elección manual conservada, actualización sin refetch por metadatos, cambio de fuente, cancelación y descarte de respuestas tardías, y catálogo vacío inhabilitado: la misma prueba verifica selecciones y solicitudes, no solo la presencia de controles.
- [x] En Windows, `node --test --test-name-pattern='shared selects disable|shared filters disable|report viewer automatically|general listings select|Viewer starts unfiltered|report selectors retain|item listing keeps search first|change-role select is disabled|an entrepreneur can only' tests\reportAdvancedFiltersModal.test.cjs tests\createCompanyUser.test.cjs` pasó 9/9. Incluye selectores compartidos, roles y compatibilidad del listado de artículos.
- [x] `npx tsc --noEmit --pretty false` pasó. ESLint de los archivos modificados no encontró errores; mantiene una advertencia preexistente por `getGroupColumnKey` sin usar en la prueba del modal. El detector mecánico de interfaz no encontró incidencias.
- [x] `node --test tests\featureDocs.test.cjs` pasó 2/2; los paquetes de Reportes y Visor contienen exactamente los tres documentos y sus enlaces locales resuelven.
- [ ] La ejecución ampliada que incluía `source revalidation keeps the report` se interrumpió tras superar 120 segundos; no se acredita esa prueba ni la suite completa.
- [ ] Navegador autenticado y percepción visual de fluidez: no ejecutados. El navegador local en `http://localhost:3000` redirigió a `/login`; no se introdujeron credenciales ni se comprobó el flujo con fuentes reales.

### Redistribución documental

- [x] Revisión estática de la matriz de responsabilidades en [requerimientos](requerimientos.md) y contraste con Tipos de reportes, Visor y parámetros y Plantillas y exportación. Se corrigieron los enlaces a los paquetes de Servidor y SharedTypes.

### Formato y escala

- [x] Decimales, paréntesis y escala independientes, importes, cantidades, porcentajes, pivote y valores originales: la [prueba de formato](../../tests/reportActiveTable.test.ts) pasó 2/2 en Windows con `node --test-name-pattern='la escala cambia importes|el formato de cifras' -e "require('ts-node').register({transpileOnly:true,compilerOptions:{module:'CommonJS',moduleResolution:'node',jsx:'react-jsx'}});require('tsconfig-paths').register({baseUrl:process.cwd(),paths:{'@/*':['src/*']}});require('./tests/reportActiveTable.test.ts')"`.
- [x] Menús y persistencia: la [prueba de interacción](../../tests/reportAdvancedFiltersModal.test.cjs), en jsdom con servicios simulados, cubre indicadores [K]/[M], selección a la derecha, iconos, retorno a unidades, foco y solicitud de impresión; también comprueba cambios rápidos habilitados, guardado en orden, errores y aislamiento de fuente. En Windows, `node --test --test-name-pattern='report preferences accept rapid|failed scale save|pending scale save stays|source revalidation keeps the report' tests\reportAdvancedFiltersModal.test.cjs` pasó 4/4. ESLint enfocado no encontró errores; señaló una variable sin usar preexistente en la prueba. `npx tsc --noEmit --pretty false` pasó.
- [ ] Navegador autenticado: quedan por contrastar el guardado sin bloqueo, los indicadores con datos reales y la impresión/PDF/Excel. Se observaron menú y submenú, pero recargas automáticas, respuestas HTTP 500 y la ausencia de fuentes compatibles impidieron completar el recorrido.

### Reportes, filtros y carga

- [x] El [estándar integral](../../../../Servidor/docs/2026-11-28-Reportes/requerimientos.md#estándar-integral-para-reportes) enlaza el servicio y visor existentes del cliente. Cambio documental: no se modificó ni volvió a ejecutar código de la interfaz.
- [x] La inspección de [ReportViewer](../../src/components/reports/ReportViewer.tsx) confirma que consume las mismas capacidades para cualquier clave de reporte. `npx tsc --noEmit --pretty false` y las dos pruebas enfocadas de controles/columnas en jsdom pasaron; la declaración de los tres reportes se verificó con la [suite de Servidor](../../../../Servidor/tests/reportRegistry.test.ts).
- [x] Encabezados de los tres reportes: la [prueba del consumidor](../../tests/reportActiveTable.test.ts) aplica `mapReportAliases` al catálogo y confirma los nombres solicitados. En Windows pasó 1/1 con `node --test-name-pattern='No Ventas y Facturación Pagos localizan' -e "require('ts-node').register({transpileOnly:true,compilerOptions:{module:'CommonJS',moduleResolution:'node',jsx:'react-jsx'}});require('tsconfig-paths').register({baseUrl:process.cwd(),paths:{'@/*':['src/*']}});require('./tests/reportActiveTable.test.ts')"`; el typecheck posterior también pasó.
- [ ] No Ventas y Facturación-Pagos en navegador autenticado: no ejecutados; no se acredita un resultado de la fuente real.

- [x] Listado de artículos: en Windows, `node --test --test-name-pattern="item listing keeps search first|source revalidation keeps the report" tests\reportAdvancedFiltersModal.test.cjs` pasó 2/2 en jsdom: búsqueda primero, columnas adicionales y ausencia de totales, pivote y ranking. La [prueba de columnas](../../tests/reportActiveTable.test.ts), ejecutada con ts-node y el selector `listado de artículos|listado de clientes muestra`, pasó 2/2; incluye compatibilidad con catálogos sin la nueva marca. `npx tsc --noEmit --pretty false` pasó.
- [ ] Verificar el listado y el layout responsive en navegador autenticado; no se ejecutó en esta actualización.
- [x] Carga y exportación diferida: en Windows, `node --test --test-name-pattern="source revalidation|category values are selectable|between filters|adding a condition" tests\reportAdvancedFiltersModal.test.cjs` pasó cuatro casos en jsdom. La [prueba](../../tests/reportAdvancedFiltersModal.test.cjs) verifica 50 filas visibles de 120, ninguna tabla completa ni preparación de exportación antes de solicitarlas, las 120 filas durante `beforeprint`, su desmontaje en `afterprint` y la impresión del reporte con todas las filas.
- [x] En Windows, `node --import tsx --test tests\reportRegistry.test.ts tests\reportComparison.test.ts` desde Servidor pasó 37 casos, incluida la reutilización de filas sin filtros y la preservación de totales. El typecheck del cliente y `npm run typecheck` del servidor pasaron.
- [ ] Verificar impresión nativa y latencia de carga con datos representativos en navegador autenticado; no se ejecutó en esta actualización. La descarga inicial sigue esperando el resultado completo: no hay carga progresiva de filas en segundo plano.
- [x] Los filtros y opciones mantienen su resultado con campos anidados, condiciones combinadas, valores vacíos y comparación; las [pruebas](../../tests/reportActiveTable.test.ts) focalizadas pasaron en Node 22 en Windows. Las pruebas de interacción de filtros y revalidación de fuente también pasaron en jsdom.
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
