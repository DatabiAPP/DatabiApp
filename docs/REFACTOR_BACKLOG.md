# Inventario de refactorización: Client y Server

Fecha de revisión: **2026-10-09**.

## Objetivo y alcance

Reducir duplicación, reutilizar las reglas comunes y separar archivos o componentes con demasiadas responsabilidades, preservando el comportamiento de la aplicación.

Este documento recoge las oportunidades identificadas en la revisión estática de **DATABI-Client** y **DATABI-Server**, y las correcciones de reportes realizadas después. Es un backlog de trabajo, no una afirmación de que se hayan refactorizado todos estos módulos ni una auditoría exhaustiva de cada archivo.

Los tamaños indicados son líneas físicas aproximadas al momento de documentar. No son un límite obligatorio: importa más la cantidad de responsabilidades y las razones por las que cambia un módulo.

**Estado inicial:** todos los ítems R01–R21 están pendientes, salvo las extracciones parciales señaladas expresamente. No se propone implementar todo en un único cambio.

## Principios

- Una regla de negocio debe tener una implementación común cuando los consumidores comparten realmente la misma semántica.
- Separar funciones puras, acceso a datos, operaciones asíncronas y presentación.
- Reutilizar helpers y hooks existentes antes de crear alternativas.
- Un componente contenedor debe coordinar capacidades, no implementar todas ellas.
- Evitar sustituir un archivo grande por un hook igual de grande o una carpeta de utilidades sin cohesión.
- No imponer un número de líneas como criterio de aceptación ni fragmentar funciones pequeñas sin beneficio.
- Mantener explícitas la autorización, la validación de entradas y las diferencias de cada flujo.
- Conservar rutas, contratos, textos, estados de carga y comportamiento de errores.
- Toda extracción debe tener pruebas de equivalencia del comportamiento afectado.

## Prioridades

| Prioridad | Significado |
|---|---|
| Alta | Duplicación confirmada o responsabilidades muy concentradas; conviene abordar primero. |
| Media | Extracción útil, pero debe hacerse después de estabilizar los flujos principales. |
| Baja / evaluar | Reutilización acotada; no justifica una abstracción compleja por sí sola. |

## 1. Client

### R01. Eliminar páginas duplicadas de fuentes de datos

**Prioridad:** alta. **Riesgo:** bajo.

- [Página de reportes](../src/app/(dashboard)/reportes/fuentes-de-datos/page.tsx).
- [Página de ajustes](../src/app/(dashboard)/centro-de-ajustes/fuentes-de-datos/page.tsx).

**Evidencia:** ambos archivos son copias exactas, confirmadas por hash. Repiten selección de datos, filtros, paginación, apertura del modal y confirmación de eliminación.

**Propuesta:** extraer un componente de página compartido y dejar ambas rutas como wrappers pequeños. No redirigir ni eliminar una ruta: eso sería un cambio de navegación, no una simple reutilización.

**Aceptación:** ambas rutas conservan su navegación y permiten listar, filtrar, crear, editar, eliminar y paginar igual que antes.

### R02. Eliminar páginas duplicadas de parámetros

**Prioridad:** alta. **Riesgo:** bajo.

- [Página de reportes](../src/app/(dashboard)/reportes/parametros/page.tsx).
- [Página de ajustes](../src/app/(dashboard)/centro-de-ajustes/parametros/page.tsx).

**Evidencia:** copias exactas, confirmadas por hash. Repiten sincronización, enriquecimiento con aliases, agrupación, filtros, paginación y modal.

**Propuesta:** un componente de página compartido para ambas rutas. Reutilizar los hooks y componentes actuales, sin crear un framework genérico para todas las páginas.

**Aceptación:** ambas entradas mantienen carga por empresa, agrupación, búsquedas, aliases, filtros y creación de parámetros.

### R03. Dividir el visor de reportes por capacidades

**Prioridad:** alta. **Riesgo:** alto si se intenta hacer de una vez.

**Archivo:** [ReportViewer.tsx](../src/components/reports/ReportViewer.tsx), aproximadamente **2.429 líneas**.

**Responsabilidades actuales:** catálogo, fuente/reporte seleccionado, consultas, fechas, filtros, agrupación, pivote, comparación, plantillas, snapshots, exportación, impresión y diálogos.

**Propuesta de separación, con nombres orientativos:**

- Estado y transiciones de configuración del reporte.
- Consulta del catálogo y ejecución del reporte.
- Derivación de filas, columnas, resúmenes y comparación visible.
- Operaciones y diálogos de plantillas.
- Operaciones de archivos, refresco de estados y descarga.
- Barra de filtros, navegación de años y resultados.
- Construcción de secciones para exportar e imprimir.

Los hooks deberían ser específicos de estas capacidades, no un único `useReportViewer` que absorba todo.

**Aceptación:** el contenedor coordina los módulos y conserva cambios de fuente, fechas, comparación, buscador, filtros, agrupación, pivote, plantillas, archivos y salidas. Cubrir cancelación de consultas y cambios rápidos de selección.

### R04. Reutilizar el resumen de configuración del reporte

**Prioridad:** media. **Riesgo:** bajo.

**Archivo:** [ReportViewer.tsx](../src/components/reports/ReportViewer.tsx).

**Evidencia:** representación semejante de la configuración en cargar plantilla, guardar plantilla y generar archivo. Hay diferencias de presentación y formateo entre las copias.

**Propuesta:** un modelo normalizado del resumen y un componente común, con las variaciones necesarias para título, nombre editable y formato de archivo.

**Aceptación:** fechas, moneda, búsqueda, agrupación, pivote, comparación y condiciones se representan consistentemente; no perder el segundo valor de filtros entre rangos ni los aliases.

### R05. Separar el modal de filtros avanzados

**Prioridad:** media.

**Archivo:** [ReportAdvancedFiltersModal.tsx](../src/components/reports/ReportAdvancedFiltersModal.tsx), aproximadamente **802 líneas**.

**Propuesta:**

- Mover los contratos de filtros a un módulo de dominio independiente del componente React.
- Extraer el estado del borrador y sus transiciones.
- Separar consulta de años disponibles de la UI.
- Separar secciones visuales de fechas/comparación, agrupación y condiciones.

**Aceptación:** editar un borrador no aplica cambios hasta confirmar; los presets actualizan sus fechas; los años disponibles corresponden al rango editado; los campos de filtrado corresponden al modo elegido; cancelar conserva la configuración aplicada.

### R06. Separar las utilidades de columnas, pivote y comparación

**Prioridad:** media. **Estado:** extracción parcial realizada.

**Archivos:** [reportColumnUtils.ts](../src/components/reports/reportColumnUtils.ts), [reportViewUtils.ts](../src/components/reports/reportViewUtils.ts) y [reportComparisonUtils.ts](../src/components/reports/reportComparisonUtils.ts).

**Evidencia:** el primer archivo construye pivotes, columnas normales/de comparación y fusiona respuestas de varios años. Las utilidades de vista combinan filtros, ordenamiento, agrupación y resúmenes.

**Propuesta:** módulos cohesivos para pivote, columnas, combinación de comparación y derivación de resultados. Los filtros de comparación ya se extrajeron a su propio helper; todavía falta separar las demás capacidades.

**Aceptación:** mantener claves de columnas, formatos, aliases, conteos, subtotales y totales por moneda; conservar `filterValues` al combinar años.

### R07. Reutilizar la descarga de Blob

**Prioridad:** media. **Riesgo:** bajo.

**Evidencia:** [ReportViewer.tsx](../src/components/reports/ReportViewer.tsx) crea un enlace y una URL de Blob para descargar snapshots, aunque existe [downloadBlobAsFile](../src/lib/downloadFile.ts), ya utilizado por otros consumidores.

**Propuesta:** utilizar ese helper para la descarga de snapshots y mantener el tratamiento de errores en el consumidor.

**Aceptación:** conservar nombre/extensión, disparar la descarga y liberar la URL. Las URLs de previsualización e impresión tienen ciclos de vida distintos y no deben reemplazarse mecánicamente por este helper.

### R08. Reutilizar cálculos de paginación local

**Prioridad:** media.

**Archivos:** [ReportFilesList.tsx](../src/components/reports/ReportFilesList.tsx), [ReportComparisonTable.tsx](../src/components/reports/ReportComparisonTable.tsx) y [usePagination.ts](../src/hooks/usePagination.ts).

**Evidencia:** los componentes repiten página actual, cantidad de páginas, índices y ajustes del rango.

**Propuesta:** reutilizar el hook existente para los cálculos compatibles. Mantener en cada consumidor sus políticas de reinicio.

**Aceptación:** archivos de **5 en 5**; comparación con su tamaño actual; eliminar el último elemento no deja una página inválida; un archivo nuevo aparece en la primera página; impresión incluye todas las filas y no solo una página.

### R09. Separar la orquestación del modal de fuentes de datos

**Prioridad:** media.

**Archivo:** [DataSourceModal.tsx](../src/components/appModals/DataSourceModal.tsx), aproximadamente **650 líneas**.

**Evidencia:** ya usa hooks reutilizables, pero mantiene creación/edición, bloqueo por sincronización, mappings, pasos, guardado y sincronización manual.

**Propuesta:** separar estado/transiciones del flujo, operaciones y presentación de los pasos. Aprovechar los hooks actuales, no duplicar sus capacidades.

**Aceptación:** mantener transición de creación a edición, detección de cambios, estado de solo lectura, validación de mappings y progreso de sincronización.

### R10. Separar el formulario de registro

**Prioridad:** media.

**Archivo:** [RegisterForm.tsx](../src/components/login/RegisterForm.tsx), aproximadamente **538 líneas**.

**Propuesta:** componentes de pasos y un hook de estado/transiciones; mantener las validaciones y la política de contraseña en sus módulos actuales.

**Aceptación:** conservar valores al navegar entre pasos, dependencias provincia/cantón/distrito, validación contextual de contraseña y pantalla de cuenta pendiente de verificación.

### R11. Separar lógica y presentación de la tabla genérica

**Prioridad:** media.

**Archivo:** [DataTable.tsx](../src/components/tableViewer/DataTable.tsx), aproximadamente **525 líneas**.

**Propuesta:** extraer formateo de celdas, clasificación de tipos y comparación de valores a funciones puras; separar componentes internos de cabecera, filas y estados cuando aporte claridad.

**Aceptación:** conservar ordenamiento controlado/no controlado, fechas, tipos numéricos, valores virtuales, columnas fijas, resúmenes y estados de carga. No equiparar automáticamente resolución de campos planos, virtuales y anidados: sus reglas actuales son distintas.

### R12. Separar operaciones del editor inline de parámetros

**Prioridad:** media.

**Archivo:** [InlineParameterEditor.tsx](../src/components/parameters/InlineParameterEditor.tsx), aproximadamente **489 líneas**.

**Propuesta:** separar persistencia/estado de operaciones y controles de valor por defecto, categorías, método de sincronización y Excel. Reutilizar [virtualParamEditorRules.ts](../src/lib/virtualParamEditorRules.ts) y la validación existente.

**Aceptación:** mantener actualización del store, rollback tras fallos, categorías válidas, restricciones por tipo y estados de descarga/carga.

### R13. Separar el modelo de edición del detalle de fila

**Prioridad:** media. **Tipo de hallazgo:** responsabilidades concentradas, no duplicación exacta.

**Archivo:** [RowDetailModal.tsx](../src/components/appModals/RowDetailModal.tsx), aproximadamente **484 líneas**.

**Propuesta:** extraer resolución de valores/aliases y estado de edición/guardado; separar pestañas de información general y parámetros. Conservar los editores especializados ya existentes.

**Aceptación:** mantener clave única, campos modificados, errores por parámetro, guardado parcial, geolocalización y parámetros calculados no editables.

## 2. Server

### R14. Dividir el servicio de parámetros virtuales

**Prioridad:** alta.

**Archivo:** [virtualParamService.ts](../../DATABI-Server/services/virtualParamService.ts), aproximadamente **1.170 líneas**.

**Responsabilidades actuales:** CRUD, reglas lógicas, resolución de tenant/modelo, invalidación de caché, plantillas Excel individuales/masivas, importación de Excel, conteos y edición manual de filas.

**Propuesta:**

- Servicio de gestión de parámetros.
- Servicio de generación de plantillas.
- Servicio de importación individual/masiva.
- Servicio de actualización de valores de filas.
- Helpers comunes de lectura de worksheet, clave única, aliases y conversión de valores.

La importación individual, masiva y edición manual repiten preparación y resolución geográfica. Compartir conversiones compatibles sin borrar sus diferencias de estados y manejo parcial de errores.

**Aceptación:** conservar transacciones del CRUD, invalidación de caché, claves únicas, validaciones de Excel, reglas calculadas, geolocalización y resultados parciales. No cambiar accidentalmente `upsert`, límites de filas ni estado de los parámetros.

### R15. Separar el motor de sincronización

**Prioridad:** alta. **Riesgo:** alto.

**Archivo:** [externalDbGenericMaster.ts](../../DATABI-Server/externalDbHelpers/externalDbGenericMaster.ts), aproximadamente **549 líneas**.

**Evidencia:** mezcla sincronización incremental, completa, manual, cron, locks, cola de eliminación, paginación del origen y escrituras. Repite adquisición/cierre del contexto.

**Propuesta:** contexto común de sincronización, ciclo de lock/limpieza y operaciones por tabla; estrategias separadas para incremental y actualización completa.

**Aceptación:** liberar locks también al fallar, respetar eliminaciones pendientes, preservar parámetros locales, progreso incremental, concurrencia y errores por tabla. No unificar políticas de error distintas sin una decisión explícita.

### R16. Centralizar resolución de tenant y modelo dinámico

**Prioridad:** alta, como soporte de R14/R15.

**Archivos:** [virtualParamService.ts](../../DATABI-Server/services/virtualParamService.ts), [tableDataService.ts](../../DATABI-Server/services/tableDataService.ts) y [externalDbGenericMaster.ts](../../DATABI-Server/externalDbHelpers/externalDbGenericMaster.ts).

**Evidencia:** resolución semejante de empresa, `dataDbName`, conexión, tabla y colección dinámica. Ya existe un helper más acotado para reportes: [reportModelUtils.ts](../../DATABI-Server/reports/reportModelUtils.ts).

**Propuesta:** resolver común tipado, con capacidades pequeñas según las necesidades del consumidor. No cargar automáticamente todas las dependencias para cada llamada.

**Aceptación:** no permitir cruces entre empresas; conservar validación de pertenencia y autorización explícitas; mantener conexión y nombre de colección correctos. La resolución de contexto no sustituye permisos.

### R17. Separar plantillas, snapshots y almacenamiento de archivos

**Prioridad:** media.

**Archivo:** [reportTemplateService.ts](../../DATABI-Server/services/reportTemplateService.ts), aproximadamente **334 líneas**.

**Propuesta:** servicio de plantillas, servicio de ciclo de vida de snapshots y adaptador de almacenamiento Blob.

**Aceptación:** conservar permisos, generación desde plantilla y desde reporte directo, estados pending/completed/failed, descargas privadas y eliminación de archivo/registro. Evitar dependencias circulares entre servicios.

### R18. Separar catálogo y ejecución de reportes

**Prioridad:** media.

**Archivo:** [reportService.ts](../../DATABI-Server/services/reportService.ts), aproximadamente **338 líneas**.

**Propuesta:** separar enriquecimiento del catálogo (aliases, parámetros disponibles y tipos) de ejecución/comparación. Conservar el registry y las estrategias actuales.

**Aceptación:** mantener catálogo por tablas disponibles, parámetros reportables, permisos, filtros de fechas, monedas, resumen y comparación. El tamaño actual no exige una fragmentación mayor.

### R19. Reutilizar cálculos de actividad de reportes sin ventas

**Prioridad:** baja / evaluar.

**Archivos:** [customersWithoutSalesReportStrategy.ts](../../DATABI-Server/reports/strategies/customersWithoutSalesReportStrategy.ts) y [itemsWithoutSalesReportStrategy.ts](../../DATABI-Server/reports/strategies/itemsWithoutSalesReportStrategy.ts).

**Evidencia:** repiten selección de claves, conjuntos de actividad y mapas de última venta anterior.

**Propuesta:** helpers pequeños de índices de actividad y fecha previa. Mantener pipelines de clientes y artículos separados: consultan tablas y relaciones diferentes.

**Aceptación:** conservar fallback de ID/nombre y límites del rango de fechas, incluidos registros sin ventas anteriores.

### R20. Evaluar un helper acotado de emisión de tokens por correo

**Prioridad:** baja / evaluar. **Tipo de hallazgo:** patrón semejante, no flujos equivalentes.

**Archivos:** [emailVerificationService.ts](../../DATABI-Server/services/emailVerificationService.ts) y [passwordResetService.ts](../../DATABI-Server/services/passwordResetService.ts).

**Evidencia:** generación de token, emisión con cooldown atómico, envío de correo y recuperación del cooldown tras un fallo.

**Propuesta:** compartir únicamente esa mecánica si permite una API pequeña y tipada. Ya se reutilizan generación/hash del token y transporte de correo.

**Aceptación:** mantener TTL distintos, elegibilidad de cada cuenta, consumo atómico, política de contraseña, revocación de sesiones y respuestas no enumerables. No fusionar verificación y recuperación en un servicio genérico de autenticación.

## 3. Reutilización entre Client y Server

### R21. Centralizar contratos y funciones puras compartidas

**Prioridad:** alta. **Dependencia:** definir alcance y publicar una versión del paquete compartido.

**Situación actual:** Client y Server **no se importan entre sí**. Ambos consumen `@ikxvxn/databi-sharedtypes`. Las siguientes oportunidades son copias de lógica o contratos, no imports cruzados existentes.

| Subítem | Evidencia | Propuesta |
|---|---|---|
| R21.1 Política de contraseñas | [Client](../src/lib/passwordPolicy.ts) y [Server](../../DATABI-Server/utils/passwordPolicy.ts) son copias exactas por hash. | Compartir constantes, reglas y códigos de resultado; el Server sigue validando obligatoriamente. |
| R21.2 Formato de exportación | [Client](../src/components/reports/export/reportExportFormat.ts) y [Server](../../DATABI-Server/reports/exportFormat.ts) repiten formato Excel y división de columnas por importe. | Centralizar funciones puras. Resolver explícitamente las diferencias de retorno para valores no numéricos y el fallback de fuente del Client. |
| R21.3 Métricas de comparación | [Client](../src/components/reports/reportComparisonUtils.ts) recalcula diferencias/porcentajes; [Server](../../DATABI-Server/reports/comparisonMetrics.ts) contiene las fórmulas. | Compartir fórmulas y tratamiento de base cero. Los totales se calculan con importes, nunca sumando porcentajes. |
| R21.4 Contratos de reportes/exportación | [API Client](../src/api/reportServices.ts), [tipos Server](../../DATABI-Server/reports/snapshotTypes.ts) y [servicio de snapshots](../../DATABI-Server/services/reportTemplateService.ts) redefinen estructuras semejantes. | Tipos comunes de columna, sección, formato, configuración y resultados; mantener separados DTOs públicos y documentos Mongoose. |
| R21.5 Normalización de búsqueda | [Utilidades de vista Client](../src/components/reports/reportViewUtils.ts) y [consulta Server](../../DATABI-Server/reports/reportQuery.ts) comparten parte de la normalización de texto. | Extraer solo la normalización compatible. No asumir que búsqueda, fechas, campos visibles y filtros completos tienen hoy semántica idéntica. |

**Decisión pendiente:** ampliar el paquete existente para contratos y funciones de dominio, o mantener contratos allí y publicar otro paquete de funciones puras. No requiere convertir los dos proyectos en monorepo.

**Límites:**

- No importar rutas relativas hacia el otro repositorio ni depender de una carpeta hermana para producción.
- No incluir React, DOM, Mongoose, Express, jsPDF, PDFKit ni credenciales en el módulo de dominio común.
- Mantener adaptadores de navegador y servidor en su lado correspondiente.
- Mantener Zod y controles obligatorios del Server; compartir reglas no convierte al formulario en una frontera de confianza.
- Usar versiones compatibles y un orden de publicación/despliegue definido.
- Mientras existan copias deliberadas, comprobar equivalencia y documentar el mecanismo temporal. No añadir nuevas copias como solución permanente.

## 4. Estado de los cambios funcionales de reportes

Estos problemas **ya se corrigieron en el código local** y no deben presentarse como pendientes de este backlog:

- Impresión utiliza las mismas secciones que las descargas.
- Con comparación activa no se incluye el reporte original.
- Buscador y filtros avanzados actúan sobre el modo correspondiente.
- Se conservan campos originales de comparación para filtros, incluidos parámetros anidados.
- Los totales se recalculan por moneda; los porcentajes indefinidos no se tratan como cero al filtrar.
- Una comparación sin coincidencias permanece vacía y no vuelve al reporte original.
- PDF e impresión separan comparaciones anchas por importe.

Referencia funcional: [REPORT_SNAPSHOTS.md](./REPORT_SNAPSHOTS.md).

**Refactor pendiente:** formalizar un modelo único del reporte visible y de su configuración, de modo que pantalla, descarga, archivo e impresión no construyan decisiones equivalentes en lugares diferentes. Aprovechar [buildExportSections](../src/components/reports/reportExportSections.ts) y [filterComparisonRows](../src/components/reports/reportComparisonUtils.ts), no crear otro pipeline paralelo.

**Estado de verificación:** las últimas correcciones tuvieron 10 pruebas de Client y 50 pruebas focalizadas de Server aprobadas, tipos en ambos y lint del Client limpios. Se comprobó HTML de impresión en navegador con datos ficticios; no se verificó todo el recorrido autenticado con datos reales ni Vercel. Esto no certifica los refactors todavía pendientes.

## 5. Elementos que no conviene dividir solo por tamaño

- Catálogos de traducciones: separar por dominio solo si mejora mantenimiento y contratos de i18n.
- Componentes base de UI: respetar su estructura y actualizaciones de origen; no fragmentarlos únicamente por líneas.
- Fuente PDF embebida: es un recurso generado, no una acumulación de responsabilidades.
- Fixtures/datos de ejemplo: mantenerlos separados de lógica, pero no aplicarles los mismos criterios que a un servicio.
- Estrategias distintas de reportes o sincronización: compartir pasos compatibles, no ocultar diferencias detrás de una abstracción con demasiadas opciones.

## 6. Orden propuesto y dependencias

| Fase | Trabajo | Dependencias reales |
|---|---|---|
| 1 | R01/R02, R07 y cálculos compatibles de R08 | Se pueden ejecutar independientemente; confirmar equivalencia de cada consumidor. |
| 2 | Pruebas de comportamiento y R03–R06: reportes y resumen común | Definir configuración/resultado visible; mantener las regresiones recientes. No necesita esperar la publicación del paquete compartido. |
| 3 | R16 y R14: contexto tenant y parámetros | Extraer el contexto común antes de cambiar sus consumidores; separar importaciones con cobertura de comportamiento. |
| 4 | R21: contratos y cálculos entre repositorios | Decisión de paquete y versión publicada antes de sustituir imports locales. Puede avanzar en paralelo con otras fases. |
| 5 | R15: sincronización | Reutilizar R16 donde corresponda y añadir pruebas de locks, eliminación y errores parciales. |
| 6 | R09–R13, R17/R18 | Cambios pequeños por capacidad; no requieren completar toda la fase anterior. |
| 7 | Evaluar R19/R20 | Implementar solo si la abstracción resultante es más simple que las implementaciones separadas. |

## 7. Validación por área

- **Client:** tipos, lint de archivos afectados y pruebas focalizadas. El Client no tiene actualmente un runner de pruebas integrado en sus scripts; las regresiones nuevas usan `node:test` y se validaron con el esbuild existente del entorno. Decidir una ejecución reproducible propia antes de ampliar sustancialmente la cobertura.
- **Reportes:** cambios de fecha dentro/fuera del modal; comparación de uno y varios años; moneda; búsqueda y condiciones combinadas; base cero; ausencia de coincidencias; paginación; agrupación/pivote; plantillas; descargas, previews, archivos e impresión.
- **Parámetros:** crear/editar/eliminar, importación individual/masiva, filas inválidas, resultados parciales, geolocalización, claves únicas, reglas lógicas y caché.
- **Sincronización:** ejecuciones concurrentes, fallo del origen, paginación, cola de eliminación, locks liberados, actualización manual y preservación de valores locales.
- **Server:** typecheck y pruebas de las capacidades afectadas; build cuando cambien módulos, imports, empaquetado o recursos.
- **Paquete compartido:** mismas entradas producen los mismos resultados en navegador y Node; importar módulos puros sin arrastrar dependencias de plataforma; validar consumidores contra la versión publicada.
- Escalar a suites completas cuando las dependencias afectadas lo justifiquen. No sustituir pruebas del resultado por comprobar únicamente que compila.

## 8. Criterio de cierre de cada refactor

1. La responsabilidad extraída tiene una frontera clara.
2. Los consumidores usan la implementación común; no quedan copias activas innecesarias.
3. Contratos y comportamiento se conservan, o cualquier cambio funcional se acuerda y prueba por separado.
4. No se debilitan autorización, validación ni manejo de errores.
5. Se ejecutan las comprobaciones apropiadas y se actualiza documentación directamente relacionada.
6. Se actualiza el estado del ítem en este documento, indicando evidencia de verificación.
7. Se mantienen los cambios sin commit salvo petición expresa.
