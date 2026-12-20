# Validación: Plantillas y archivos de reporte

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Evidencia y criterios de aceptación

### Injerencia pendiente: configuración avanzada

- [ ] Verificar que recetas, snapshots y exportaciones mantienen la moneda y población correctas y no presentan como completos valores o conversiones no verificables. Ejecutar criterios previos y [validación cruzada](../2026-12-17-Configuracion-avanzada-empresa/validacion.md); no ejecutado.

- **Pruebas locales:** `npm test` pasó (203/203), incluidos formatos, estados y permisos en `tests/exportFormat.test.ts` y `tests/authorization.test.ts`. El almacenamiento simulado no acredita disponibilidad remota.
- **Confirmado en navegador local:** se listó y cargó una plantilla existente y, por separado, apareció un PDF completado en reportes guardados. Se abrió la vista previa, pero un fallo de la pestaña impidió verificar su contenido. No se validaron generación de archivos, descarga ni denegación con otro perfil.
- [x] **Revisión documental:** la frontera de responsabilidades distingue recetas/archivos de tipos, ejecución, conversión y presentación; los enlaces locales resuelven.
