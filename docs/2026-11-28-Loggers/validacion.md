# Validación: Registros de actividad — Cliente

[Plan](plan.md) · [Requerimientos](requerimientos.md) · [Validación](validacion.md) · [Constitución](../../constitución.md)

## Refactor compartido: evidencia vigente

### Injerencia pendiente: configuración avanzada

- [ ] Validar visualización autorizada de eventos de configuración y cambios de empresa, aislamiento y redacción, sin eventos por lectura. Ejecutar criterios existentes y [validación cruzada](../../../../Servidor/docs/2026-12-17-Configuracion-avanzada-empresa/validacion.md); no ejecutado.

- [x] `node --test --test-reporter=spec tests\logsPage.test.cjs tests\activityGrantLocalization.test.cjs` (Windows, jsdom): **31/31** aprobadas. [logsPage.test.cjs](../../tests/logsPage.test.cjs) verifica listado y páginas masivas cacheadas, permiso avanzado, localización, foco inicial, carga centrada, revocación con respuesta diferida y cierre definitivo de la selección al cambiar de alcance.
- [x] Restauración desde el modal extraído: la prueba de integración verifica previsualización, confirmación con el modo autorizado, invalidación del listado y permanencia del resultado en el diálogo.
- [x] Retención usa el mismo hook de carga: las pruebas verifican confirmación antes de reducir, revisión actualizada en guardados sucesivos, errores visibles, cancelación al cambiar de empresa y descarte del borrador al revocar acceso.
- [x] `npx.cmd tsc --noEmit` y ESLint focalizado en las dos páginas, el detalle, las transformaciones, el hook compartido y la prueba: aprobados en Windows.
- [x] `git diff --check` aprobado; el paquete conserva exactamente tres Markdown y todos sus enlaces locales resuelven.
- [ ] Repetir el recorrido visual autenticado después del refactor, incluidos anchos estrecho/amplio y retorno de foco al cerrar. No se realizó una nueva inspección en navegador; la evidencia visual de abajo corresponde a la implementación anterior.

## Evidencia anterior y criterios pendientes

- [x] Consultas y filas: `node --test tests\logsPage.test.cjs` (Windows) pasó 20/20 en [logsPage.test.cjs](../../tests/logsPage.test.cjs): permiso específico, campos con ojo, carga diferida, booleanos, alias, moneda `ALL`, periodo, orden, operadores y valores desconocidos. Después del cambio de foco, `node --test --test-name-pattern 'viewed row opens its current data' tests\logsPage.test.cjs` pasó 1/1: título enfocado, tooltip cerrado y acceso posterior por teclado. `npx.cmd tsc --noEmit` y ESLint focalizado pasaron.
- [x] Navegador autenticado: se abrió una fila consultada y un reporte; se observaron los valores actuales, «Sí», «Moneda: Todas», el foco en el título y el nuevo tooltip al pasar el puntero. La carga transitoria se verificó con una respuesta diferida en la prueba, no visualmente; no se probó en ese recorrido la revocación ni el responsive.
- [x] Revisión de código de esta actualización: el API devuelve etiquetas únicas cuando varias columnas protegidas comparten una etiqueta genérica; el detalle inicial y las páginas siguientes conservan la correspondencia exacta con las celdas, y la página del visor obtiene encabezados desde las filas si una respuesta antigua no trae `changeColumns`.

- [x] Revisión estática registrada: filtros y búsqueda forman la consulta paginada y su clave de caché; el Servidor limita la búsqueda a metadatos de resumen no sensibles y 200 caracteres.
- [x] Revisión estática registrada: los detalles ordinarios autorizados vienen en el listado y las páginas masivas posteriores se cargan al navegar; la fila consultada solicita sus valores actuales al abrirse.
- [x] En Windows, `node --test --test-reporter=spec tests/logsPage.test.cjs tests/dataTable.test.cjs tests/dataSourceActivityLog.test.cjs tests/activityGrantLocalization.test.cjs` pasó 60 casos en jsdom, incluyendo paginación, carga, caché y etiquetas.
- [x] `npx.cmd tsc --noEmit` (Windows): typecheck completo de Cliente aprobado.
- [ ] Verificar en navegador autenticado categorías, acciones, estados, filtros, permisos, detalles y presentación responsive. No se pudo hacer el recorrido registrado: la sesión disponible redirigió a /login.
- [ ] Verificar que cambiar o renovar la sesión no permita que una respuesta anterior limpie los permisos de la sesión actual. La revisión estática registró una posible carrera en useInitialSessionSync; no se midió en navegador.
- [ ] Ejecutar pruebas focalizadas para búsqueda paginada y resultados por campo de cargas Excel, incluidos rechazos, fallos y ausencia de cambios aplicados. No se repitieron pruebas después de esos cambios.
- [x] Revisión de código: los encabezados masivos conservan el alias recibido cuando no hay clave localizable y las etiquetas genéricas se alinean con sus celdas; se quitó el tooltip del icono de recurso.
- [ ] Verificar en navegador que todos los detalles usan el icono específico del recurso en azul sin tooltip, que las cargas muestran cada nombre/alias de campo disponible en sus encabezados y que el subtítulo comparte el espaciado amplio de `ActivityResourceLabel`.
- [ ] Verificar que todas las cargas Excel abren DataViewer paginado, incluidas las fallidas sin cambios aplicados, y que cada campo rechazado aparece bajo su columna dinámica como «No aplicado».
- [ ] Confirmar instalación limpia de SharedTypes desde el registro; la versión 0.0.128 está fijada por el consumidor, pero el paquete aún no se publicó.
- [ ] Verificar en UI una importación con varias columnas rechazadas en una fila, mostrando cada columna «No aplicado» en DataViewer.
- [ ] Comparar el detalle de una actualización de parámetro con el de empresa: icono junto al campo, texto anterior/nuevo sin negrita y título sin «Valor del parámetro».

Revisión de código de la implementación anterior: el título común reutiliza el icono específico del recurso en azul y no presenta tooltip; ambos subtítulos comparten mayor separación mediante `ActivityResourceLabel` y `ActivityDetailCard`. `ActivityChangeValue` se reutiliza en cambios puntuales y celdas masivas. La página monta DataViewer para cualquier detalle `bulk`, incluso sin deltas, y el Servidor conserva campos rechazados con `outcome` sin valores del archivo. Los criterios añadidos para múltiples campos rechazados y la comparación visual de actualizaciones quedan pendientes de verificación; no se realizó revisión visual autenticada en esta actualización.
- [x] Revisión de código de esta actualización: los valores `type`, `populationMethod`, `syncMethod` y `status` de parámetros, así como los selectores de sincronización de fuentes, usan los catálogos localizados existentes; los campos de tablas reutilizan los alias de valores y los booleanos las etiquetas del visor. Las claves sin opción asociada mantienen el valor recibido. Los cambios no paginados omiten tooltips que repetirían «Valor anterior» y «Valor nuevo».
- [x] Revisión de código: el registro de apertura de fila es no bloqueante y un fallo de transporte muestra un aviso localizado sin impedir abrir el detalle.
- [x] `npm.cmd run lint -- 'src/app/(dashboard)/registros-de-actividad/page.tsx' src/components/logActivity/activityRecordPresentation.ts src/api/reportServices.ts src/components/reports/ReportFilePreviewDialog.tsx` (Windows): ESLint aprobado.
- [ ] Ejecutar pruebas focalizadas de los valores localizados y revisar visualmente los tooltips en detalles paginados y no paginados. La revisión focalizada de esa actualización quedó pendiente.
- [x] `node --test tests\activityGrantLocalization.test.cjs` (Windows): siete pruebas aprobadas. La prueba del diálogo comprueba la agrupación por recurso, los iconos accesibles de permisos otorgados y revocados sin subtítulos repetidos, roles distintos, traducciones y cambios desconocidos. También se verifican los autores del detalle. ESLint de página y catálogo aprobado; revisión visual autenticada pendiente.
- [ ] Verificar visualmente el detalle de cambios de matriz en una sesión autenticada. La ruta local redirigió a inicio de sesión, por lo que no se pudo abrir el detalle.
- [ ] Verificar en navegador autenticado que la categoría avanzada y los valores sensibles solo se presentan a usuarios con el permiso específico. No se realizó recorrido visual en esta actualización.
- [x] Autor al inicio del subtítulo: `node --test tests\activityGrantLocalization.test.cjs` en Windows cubre usuario, sistema, nombre no disponible, ausencia de contexto y orden frente a fuente y tabla, sin mostrar IDs.
- [ ] Verificar visualmente el autor y el ajuste del subtítulo en anchos estrecho y amplio con sesión autenticada; no se realizó recorrido visual para este cambio.