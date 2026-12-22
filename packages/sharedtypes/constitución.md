# Constitución de DATABI — SharedTypes

## Misión o propósito

Mantener un contrato público para que cliente y servidor interpreten de la misma manera los datos de DATABI. El SAD describe la separación entre capas y su comunicación por HTTP/REST; este paquete materializa esos límites en el código actual, no es un subsistema de negocio adicional del ERS.

- Los contratos de identidad, permisos, fuentes, parámetros y reportes mantienen semántica y forma compatibles para ambos consumidores. Un cambio incompatible requiere una migración coordinada y explícita.
- El contrato distingue configuración y resultado: empresa y permiso, origen y tabla, parámetro y valor, plantilla y ejecución, y archivo generado.
- El catálogo común de orígenes, campos y alias evita interpretaciones distintas. La autorización, validación de entradas, consultas, persistencia y presentación quedan en las capas que las ejecutan.

La misión y sus reglas son el contrato estable. Solo se enmiendan con aprobación explícita y trazabilidad al ERS/SAD; los cambios de tecnología y de estado del roadmap no alteran ese contrato.

## Tecnologías

Base actual, contrastada con el [manifiesto](./package.json):

- TypeScript y `tsc` para compilar JavaScript y declaraciones de tipos.
- Paquete npm `@dyland.blue/databi-sharedtypes`, consumido bajo el alias `@ikxvxn/databi-sharedtypes`. El [punto de entrada público](./src/index.ts) incluye reexportaciones de la base histórica.

## Roadmap de implementación

Cada objetivo se cierra por separado. `[x]` indica una pieza localizada en código o documentación técnica, no una prueba integral ni evidencia de producción; `[ ]` indica implementación o validación por cerrar.

- [x] Exportar los contratos de sesión y autenticación ([punto de entrada](./src/index.ts), ERS §3.1).
- [x] Exportar el vocabulario de recursos, acciones y permisos ([autorización](./src/authorization.ts), ERS §3.3 y §3.10).
- [x] Exportar tablas y campos de QuickBooks Desktop ([catálogo](./src/defaultTablesByExternalDb.ts), ERS §3.5).
- [x] Compartir el contrato de metadatos de reportes con `pivotable` opcional (ERS §3.7; ver contrato de pivoteo).
- [ ] Comprobar que ambos consumidores aceptan un catálogo que omite `pivotable` y conservan el valor cuando está presente.
- [ ] **Pendientes aprobados de producto:** envío de reportes y gráficos integrados en reportes/exportaciones (ERS §3.8–3.9). No se declaran contratos públicos para esas capacidades como implementados.

- [x] Exportar los DTO del [contrato público de Loggers](../../docs/features/2026-11-28-Loggers/requerimientos.md) para consulta, retención por empresa y restauración desde `src/index.ts`.
- [ ] Publicar/adoptar el paquete candidato y validar ambos consumidores con una instalación limpia; la persistencia, autorización en ejecución y futuras notificaciones quedan fuera del contrato.

Receta y plantilla nombran la misma configuración reutilizable; no implican un contrato de programación.

## Fuentes y especificaciones

Esta sección separa la procedencia del contrato del detalle operativo. Fuentes oficiales: [ERS V1, §3 y §4](<../../Documentación/ERS - Databi V1.pdf>) y [SAD V1, §5.2 y §6–9](<../../Documentación/SAD - databi V1.pdf>). Los PDF están fuera del repositorio y las rutas corresponden a la estructura local de DATABI.

- [Mapa global de features](../../docs/features/2026-11-28-Navegacion-de-features/requerimientos.md): fuente única de especificaciones del monorepo para FE, BE y contratos compartidos.
- [Guía de contribución](./CONTRIBUTING.md): convenciones de trabajo.
- [spec-generator skill](../../.github/skills/spec-generator/SKILL.md): procedure for creating and validating global feature specifications.
