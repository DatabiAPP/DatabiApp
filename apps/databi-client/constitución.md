# Constitución de DATABI — Cliente

## Misión o propósito

Dar a las pequeñas y medianas empresas una interfaz web para entender sus datos contables sin depender de consultas técnicas: elegir una empresa, conectar sus fuentes, explorar y enriquecer sus datos y convertirlos en reportes reutilizables (ERS §1.4).

- La empresa activa debe ser visible. Al cambiarla, la interfaz no debe mostrar datos ni reutilizar selecciones de otra empresa (ERS §3.10).
- La interfaz guía el acceso, la recuperación de cuenta y la administración según permisos. Mostrar u ocultar un control no sustituye la autorización del servidor (ERS §3.1–3.4).
- Los usuarios autorizados pueden configurar fuentes y parámetros, analizar mediante filtros y agrupaciones y guardar la configuración como receta o plantilla. Una plantilla no equivale a un archivo generado (ERS §3.5–3.7).
- Las visualizaciones y exportaciones deben corresponder al resultado elegido. La interfaz distingue un resultado vacío de un error y no anuncia un envío sin confirmación (ERS §3.7–3.9).

La misión y sus reglas son el contrato estable. Solo se enmiendan con aprobación explícita y trazabilidad al ERS/SAD; los cambios de tecnología y de estado del roadmap no alteran ese contrato.

## Tecnologías

Base actual, contrastada con el [manifiesto](./package.json) y el SAD §5.2, §6 y §8:

- Next.js, React y TypeScript para la aplicación web.
- Redux Toolkit para el estado compartido; Tailwind CSS y componentes sobre Radix UI para presentación.
- HTTP/REST y `@ikxvxn/databi-sharedtypes` para el intercambio con el servidor; Zod para la validación en la interfaz.

## Roadmap de implementación

Cada objetivo se cierra por separado. `[x]` indica una pieza localizada en código o documentación técnica, no una prueba integral ni evidencia de producción; `[ ]` indica implementación o validación por cerrar.

- [x] Mostrar un selector de empresa en el acceso ([vista](./src/app/login/select-business/page.tsx), ERS §3.10).
- [x] Exponer la recuperación de contraseña ([vista](./src/app/auth/reset-password/page.tsx), ERS §3.4).
- [x] Mostrar la gestión de usuarios ([vista](<./src/app/(dashboard)/centro-de-ajustes/gestion-de-usuarios/page.tsx>), ERS §3.2).
- [x] Mostrar la gestión de roles ([vista](<./src/app/(dashboard)/centro-de-ajustes/roles-de-usuario/page.tsx>), ERS §3.3).
- [x] Mostrar la configuración de fuentes ([vista](<./src/app/(dashboard)/centro-de-ajustes/fuentes-de-datos/page.tsx>), ERS §3.5).
- [x] Mostrar la configuración de parámetros ([vista](<./src/app/(dashboard)/centro-de-ajustes/parametros/page.tsx>), ERS §3.6).
- [ ] Completar la interfaz de configuración avanzada: moneda base por empresa, moneda local resuelta por el servidor con CRC por defecto y parámetros obligatorios agrupados sin alterar sus permisos ([requerimientos](../../docs/features/2026-11-28-Acceso-y-empresas/requerimientos.md)).
- [x] Guardar y reutilizar recetas (plantillas) ([flujo de reportes](../../docs/features/2026-11-28-Plantillas-y-archivos/requerimientos.md), ERS §3.7).
- [x] Descargar archivos generados, separados de las plantillas ([exportación](../../docs/features/2026-11-28-Plantillas-y-archivos/requerimientos.md), ERS §3.7).
- [ ] Cambiar de empresa durante una carga del visor: no debe aparecer ninguna fila de la empresa anterior (ERS §3.10).
- [x] Implementar el visor de [Registros de actividad](../../docs/features/2026-11-28-Loggers/requerimientos.md) con acceso lateral condicionado, categoría, detalle paginado, valores/trazas autorizados, confirmación de restauración y catálogo español.
- [x] Añadir al Centro de Ajustes la consulta y configuración autorizada de la retención del detalle y del log por empresa.
- [ ] Completar selección de empresa propia del visor, validar los cambios de contexto en navegador y ampliar restauración a entidades soportadas cuando el Servidor las implemente.
- [ ] **Pendiente aprobado:** previsualizar gráficos que respondan a los filtros del reporte (ERS §3.9).
- [ ] **Pendiente aprobado:** conservar los gráficos al exportar el reporte (ERS §3.9).
- [ ] **Pendiente aprobado:** mostrar el resultado del envío de reportes por correo (ERS §3.8).

## Fuentes y especificaciones

Esta sección separa la procedencia del contrato del detalle operativo. Fuentes oficiales: [ERS V1, §1.4 y §3–5](<../../../Documentación/ERS - Databi V1.pdf>) y [SAD V1, §5–8 y §11](<../../../Documentación/SAD - databi V1.pdf>). Los PDF están fuera del repositorio y las rutas corresponden a la estructura local de DATABI.

- [Mapa global de features](../../docs/features/2026-11-28-Navegacion-de-features/requerimientos.md): fuente única de especificaciones del monorepo para FE y BE.
- [Guía de contribución](./CONTRIBUTING.md): convenciones de trabajo.
- [spec-generator skill](../../.github/skills/spec-generator/SKILL.md): procedure for creating and validating global feature specifications.
- [databi-app-guide skill](../../.github/skills/databi-app-guide/SKILL.md): UI design system, 4-level reuse protocol, loading/motion invariants, and static audit for new pages, new sections, modals, and redesigns.
