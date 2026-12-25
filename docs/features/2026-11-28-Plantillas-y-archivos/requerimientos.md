# Requerimientos: Plantillas, archivos y exportaciones

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | **Requerimientos** | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Requerimientos: Plantillas y exportación

### Alcance, decisiones y contexto

Receta y plantilla son la misma configuración reutilizable, no un archivo ni una tarea programada. Las exportaciones inmediatas se preparan en la interfaz; los archivos guardados siguen el ciclo del servidor. Gráficos integrados y envío de reportes son [pendientes aprobados](../../../apps/databi-client/constitución.md#roadmap-de-implementación).

#### Frontera de responsabilidad

- Esta capacidad gestiona formato solicitado, escala visible, preparación inmediata de impresión/PDF/Excel y presentación de archivos guardados.
- Las preferencias persistidas pertenecen a esta feature; no se duplican en filtros, columnas ni parámetros.
- Los valores originales, límites y periodos siguen perteneciendo a [Reportes del cliente](../2026-11-28-Reportes/requerimientos.md) y al contrato del servidor.
- La escala modifica solo presentación: cálculos, moneda, cantidades y porcentajes se conservan. La conversión y los datos parciales se documentan en [consolidación monetaria](../2026-11-28-Consolidacion-monetaria/requerimientos.md). Las exportaciones inmediatas conservan los campos calculados en `baseCurrency` (incluido `amountInBaseCurrency` en tablas de ventas de Etapa 1), los importes nativos y el estado `null` frente a `0`, sin recalcular tipos de cambio en el cliente o exportador.

#### Presentación de modales de plantillas y archivos (FE)

- **Listado de plantillas (`ReportTemplatesList`) y Archivos de reportes (`ReportFilesList`) — diseño gemelo:**
  - Cabecera estándar (`SeccionTitleGroup` sin `balancedSpacing`): título limpio (`Plantillas` / `Archivos de reportes`) y subtítulo contextual (`[NotepadText]` sección; en archivos también `[Mail]` con tooltip `"Correo al que se enviarán reportes"`), filtrados por `allowedReportKeys`.
  - Barra superior única de 1 fila (sin pasos `①`/`②` ni `Ocultar controles`): `SearchInput` (`flex-1`, sin `<Label>` redundante) + componente compartido `SelectionActionButtons` (dos botones de icono `ListChecks` primary y `ListX` danger con tooltip, habilitados/deshabilitados según la selección actual, igual que en `ColumnSelectionChecklist`).
  - Lista desplazable continua (sin paginación) de tarjetas `ExpandableListItem` estrictamente de **2 líneas** (`shrink-0`, `singleLineDescription` + `TruncatedTooltipText` + `ActivityResourceLabel singleLine` con elipsis `…`; **regla general de diseño:** el tooltip sobre los valores de filas/tarjetas aparece **solo** cuando el texto realmente se recortó por overflow `scrollWidth > clientWidth`, igual que en `DataTable`), acordeón único perezoso con `ConfigurationSummaryGrid` + `TagValueList` y flechas `↑`/`↓`, usando **avatar seleccionable** (`Opción 3A`): el círculo de icono de recurso se transforma suavemente en checkbox circular al hacer `hover` o mientras exista ≥1 selección activa (`selectionMode`), resaltando la tarjeta seleccionada (`border-primary/40 bg-primary/[0.03]`).
  - **Barra contextual de selección (`SelectionBulkBar`):** al seleccionar **`> 1`** elementos, se despliega suavemente (`.expandable-list-content`) debajo del buscador con tinte suave (`border-primary/25 bg-primary/5`), mostrando explícitamente **`{n} seleccionados`** a la izquierda y las acciones de lote a la derecha (con texto en escritorio `sm:` y solo icono con tooltip en móvil `< sm`).
  - Acciones individuales a la derecha separadas por divisor vertical fino del chevron `⌄`: botones de icono en escritorio (`sm:` — `Cargar`, `Eliminar` en plantillas; `Ver`, `Descargar`, `Enviar`, `Eliminar` en archivos) y menú **`⋮`** (`EllipsisVertical`) en móvil (`< sm`) vía `useIsMobile(640)` para preservar el texto legible en pantallas pequeñas.
  - Pie fijo `ModalFooter` (`flex-row` en todos los anchos): contador `[ListChecks] {n} / {total}` siempre a la izquierda (`leadingContent`) y `Cerrar` a la derecha en la misma fila.
- **Crear plantilla / Generar reporte (`ReportTemplateDialog`):** títulos limpios (`Crear plantilla`, `Generar reporte`) con subtítulo `[NotepadText]` de sección; paso `①` entrada (`Nombre de la plantilla` sin `<Label>` duplicado / `Datos del archivo`), paso `②` configuración en tarjeta tipo logger (`rounded-lg border bg-card flex-1`) usando el componente compartido `ConfigurationSummaryGrid` (`DetailField` `font-normal` + `TagValueList` + flechas `↑`/`↓`) y `ModalFooter` fijo al fondo.
- **Rendimiento y caché de selectores:** el catálogo de reportes por fuente y las plantillas por empresa deben cachearse en store compartido (con invalidación al crear/eliminar) para evitar re-consultas al cambiar de fuente/reporte o abrir plantillas.
- **Vista previa (`ReportFilePreviewDialog`):** `h-[90vh]`, cuerpo `overflow-hidden`, visor PDF con `pdfjs-dist` (carga diferida lazy-loaded en `<canvas>` ajustado al 100% del ancho con `ResizeObserver`, `devicePixelRatio` nítido, scroll continuo de páginas y zoom `- / + / Ajustar` + contador de páginas), Excel al 100% disponible (`min-h-0 flex-1`, sin `max-h-[60vh]`), aviso de filas truncadas en tooltip `(i)` en `descriptionAction` a la derecha de `"Vista previa del reporte"`, carga centrada con `TableState` + `Spinner size-8` y `ModalFooter` fijo (`Descargar` sin ícono).

Trazabilidad: ERS §3.7.

## Backend (BE) — Requerimientos: Plantillas y archivos de reporte

### Alcance, decisiones y contexto

Receta y plantilla nombran la misma configuración reutilizable, no un archivo ni una tarea programada. El archivo conserva el resultado generado y tiene un ciclo separado. Un estado completado no garantiza que el objeto siga en el almacén. Envío de reportes y gráficos integrados se siguen como [pendientes aprobados](../../../apps/databi-server/constitución.md#roadmap-de-implementación).

#### Frontera de responsabilidad

- Esta capacidad controla autorización y persistencia de plantillas, snapshots solicitados de formato/escala y estado/almacenamiento de archivos generados.
- Las reglas de negocio y los datos incluidos antes de exportar pertenecen a [tipos de reportes](../2026-11-29-Tipos-de-reportes/requerimientos.md).
- La ejecución y preparación del resultado pertenecen a [API y reglas de reportes](../2026-11-28-Reportes/requerimientos.md).
- La conversión y los importes parciales pertenecen a [consolidación monetaria](../2026-11-28-Consolidacion-monetaria/requerimientos.md); el archivo conserva el `baseCurrency`, los valores nativos y los campos calculados en moneda base (incluido `amountInBaseCurrency` en tablas de ventas de Etapa 1) con su estado (`null` ≠ `0`), sin recalcular tipos de cambio ni convertir ausencias a cero o valor completo.
- La presentación interactiva e inmediata se coordina con plantillas y exportación del cliente.

Trazabilidad: ERS §3.7.
