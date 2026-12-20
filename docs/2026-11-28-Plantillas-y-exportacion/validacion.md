# Validación: Plantillas y exportación

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Evidencia y criterios de aceptación

### Injerencia pendiente: configuración avanzada

- [ ] Contrastar pantalla, plantillas y exportaciones con la población y moneda verificables, sin etiquetar importes CRC como USD/EUR. Ejecutar criterios existentes y [validación cruzada](../../../../Servidor/docs/2026-12-17-Configuracion-avanzada-empresa/validacion.md); no ejecutado.

- **Pruebas locales:** hubo fallos de actualización o reintento de plantillas y sondeo de archivos. No se da el flujo completo por aprobado.
- **Confirmado en navegador local:** en Más acciones → Ver plantillas disponibles, se inspeccionó y cargó una receta existente. La aplicación confirmó la carga, aplicó el reporte y limpió la búsqueda previa. Ver reportes guardados abrió una lista separada con un PDF completado.
- **Validación interrumpida:** se abrió el diálogo de vista previa del PDF, pero la pestaña falló durante la comprobación; no se confirmó el contenido ni se descargó el archivo. No se crearon plantillas ni archivos nuevos ni se cotejaron impresión y exportaciones.
- [x] **Revisión documental:** se delimitó qué corresponde a preparación/exportación del cliente frente a las reglas de reportes, servidor y moneda; no se modifica código.
