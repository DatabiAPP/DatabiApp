# Validación: Plantillas, archivos y exportaciones

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | [Requerimientos](requerimientos.md) | **Validación** | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Validación: Plantillas y exportación

### Evidencia y criterios de aceptación

#### Injerencia pendiente: configuración avanzada

- [ ] Contrastar pantalla, plantillas y exportaciones con la población y moneda verificables, sin etiquetar importes CRC como USD/EUR. Ejecutar criterios existentes y [validación cruzada](../2026-12-17-Configuracion-avanzada-empresa/validacion.md); no ejecutado.
- [ ] **Injerencia Etapa 1 (Consolidación monetaria):** verificar que exportaciones inmediatas conservan `amountInBaseCurrency` / `baseCurrency` y distinguen `null` de `0` sin recalcular FX; ver [validación de Consolidación monetaria](../2026-11-28-Consolidacion-monetaria/validacion.md).

- **Pruebas locales:** hubo fallos de actualización o reintento de plantillas y sondeo de archivos. No se da el flujo completo por aprobado.
- **Confirmado en navegador local:** en Más acciones → Ver plantillas disponibles, se inspeccionó y cargó una receta existente. La aplicación confirmó la carga, aplicó el reporte y limpió la búsqueda previa. Ver reportes guardados abrió una lista separada con un PDF completado.
- **Validación interrumpida:** se abrió el diálogo de vista previa del PDF, pero la pestaña falló durante la comprobación; no se confirmó el contenido ni se descargó el archivo. No se crearon plantillas ni archivos nuevos ni se cotejaron impresión y exportaciones.
- [x] **Revisión documental:** se delimitó qué corresponde a preparación/exportación del cliente frente a las reglas de reportes, servidor y moneda; no se modifica código.

## Backend (BE) — Validación: Plantillas y archivos de reporte

### Evidencia y criterios de aceptación

#### Injerencia pendiente: configuración avanzada

- [ ] Verificar que recetas, snapshots y exportaciones mantienen la moneda y población correctas y no presentan como completos valores o conversiones no verificables. Ejecutar criterios previos y [validación cruzada](../2026-12-17-Configuracion-avanzada-empresa/validacion.md); no ejecutado.
- [ ] **Injerencia Etapa 1 (Consolidación monetaria):** verificar que archivos guardados preservan `baseCurrency`, valores nativos y estados `null` / `unsupported` / `missing-data` sin convertir ausencias a cero; ver [validación de Consolidación monetaria](../2026-11-28-Consolidacion-monetaria/validacion.md).

- **Pruebas locales:** `npm test` pasó (203/203), incluidos formatos, estados y permisos en `tests/exportFormat.test.ts` y `tests/authorization.test.ts`. El almacenamiento simulado no acredita disponibilidad remota.
- **Confirmado en navegador local:** se listó y cargó una plantilla existente y, por separado, apareció un PDF completado en reportes guardados. Se abrió la vista previa, pero un fallo de la pestaña impidió verificar su contenido. No se validaron generación de archivos, descarga ni denegación con otro perfil.
- [x] **Revisión documental:** la frontera de responsabilidades distingue recetas/archivos de tipos, ejecución, conversión y presentación; los enlaces locales resuelven.
