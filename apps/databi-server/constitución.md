# Constitución de DATABI — Servidor

## Misión o propósito

Proveer la API que integra fuentes contables, aísla los datos de cada empresa y los transforma en información consultable, enriquecida y reportable. El servidor es la autoridad para las reglas de negocio y para decidir quién accede a cada recurso.

- Autenticar y validar permisos sobre la empresa real del recurso en cada operación protegida. Ni el identificador que entrega el cliente ni la interfaz conceden acceso. Los datos y artefactos de una empresa no pueden quedar disponibles para otra (ERS §3.1–3.4, §3.10 y §5).
- Integrar fuentes externas mediante adaptadores, empezando por QuickBooks. Validar mapeos y relaciones, registrar las sincronizaciones y mantener trazabilidad de los cambios en los datos enriquecidos sin exponer secretos (ERS §3.5–3.6).
- Validar las referencias al reutilizar recetas y conservar la diferencia entre plantilla, ejecución y archivo. Las exportaciones deben respetar permisos, filtros y significado de los datos (ERS §3.7 y §3.9).
- Validar los destinatarios y registrar el resultado de un envío sin revelar datos de otras empresas. El envío de reportes es distinto del correo de autenticación (ERS §3.4 y §3.8).

La misión y sus reglas son el contrato estable. Solo se enmiendan con aprobación explícita y trazabilidad al ERS/SAD; los cambios de tecnología y de estado del roadmap no alteran ese contrato.

## Tecnologías

Base actual, contrastada con el [manifiesto](./package.json) y el SAD §5.2 y §7–9:

- Node.js, TypeScript y Express para la API HTTP/REST; Zod para validar entradas.
- MongoDB y Mongoose para el estado central y los datos por empresa; adaptadores para las fuentes contables externas.
- Para transacciones de roles entre la base central y el tenant, ambas bases comparten clúster y la cuenta central dispone de acceso al tenant ([aislamiento](../../docs/features/2026-11-28-Acceso-y-empresas/requerimientos.md)).
- `@ikxvxn/databi-sharedtypes` para el contrato con la interfaz; Vercel Blob para almacenar archivos de reportes.

## Roadmap de implementación

Cada objetivo se cierra por separado. `[x]` indica una pieza localizada en código o documentación técnica, no una prueba integral ni evidencia de producción; `[ ]` indica implementación o validación por cerrar.

- [x] Interponer autorización por empresa en las rutas de reportes ([rutas](./routes/reportRoutes.ts), ERS §3.3 y §3.10).
- [x] Definir rutas de recuperación de cuenta ([rutas](./routes/authRoutes.ts), ERS §3.4).
- [x] Integrar QuickBooks Desktop mediante un adaptador ([handler](./externalDbHelpers/quickBooksDesktopHandler.ts), ERS §3.5).
- [x] Definir rutas para gestionar parámetros virtuales ([rutas](./routes/virtualParamRoutes.ts), ERS §3.6).
- [x] Separar la ejecución manual de reportes, el CRUD de plantillas y la generación de archivos ([ejecución](./routes/reportRoutes.ts), [plantillas y archivos](./routes/reportTemplateRoutes.ts), ERS §3.7, alcance parcial).
- [ ] Completar la configuración avanzada por empresa y validar sus efectos en fuentes, moneda, permisos y cálculos; conservar moneda base empresarial y declaraciones por fuente, usar CRC por defecto donde corresponda y no introducir conversiones no verificables ([requerimientos](../../docs/features/2026-12-17-Configuracion-avanzada-empresa/requerimientos.md)).
- [ ] Verificar que un usuario de otra empresa no puede descargar un archivo ajeno aunque conozca su identificador (ERS §3.10).
- [ ] Comprobar que un cambio de rol deja un registro que identifica actor, empresa y operación (ERS §3.3).
- [ ] Comprobar que una sincronización fallida deja un resultado consultable, sin credenciales en el registro (ERS §3.5).
- [ ] Completar la cobertura de Registros de actividad: auditar cambios de recursos, consultas individuales permitidas de Datos, restauraciones confirmadas y, bajo `log:read_advanced_activity`, ejecuciones/exportaciones de reportes, previsualizaciones/descargas de archivos guardados y aperturas explícitas de detalles de filas. Excluir navegación, listados y lecturas de Registros de actividad; mantener autorización por categoría/detalle, redacción de secretos técnicos y retención documentadas. Registros de actividad usa exclusivamente una colección `logs` en la base existente de cada empresa; DATABI queda fuera del almacenamiento de auditoría ([requerimientos](../../docs/features/2026-11-28-Loggers/requerimientos.md)).
- [x] Añadir la base técnica de Registros de actividad: Winston JSON, correlación HTTP, consultas autorizadas, retención programada y fuentes reutilizadas para permisos, configuración de fuentes y exportaciones ([plan](../../docs/features/2026-11-28-Loggers/plan.md)). La cobertura de productores y la migración del diseño anterior siguen abiertas en el objetivo anterior.
- [ ] Verificar que una plantilla con un atributo retirado no produce un reporte silenciosamente incorrecto (ERS §3.7).
- [ ] **Pendiente aprobado:** enviar reportes por correo y registrar el resultado (ERS §3.8). No confundir con el correo de cuenta.
- [ ] **Pendiente aprobado:** conservar gráficos integrados en los archivos de reporte (ERS §3.9).

Receta es sinónimo de plantilla: guarda configuración reutilizable, no implica programación. El cron existente sincroniza fuentes de datos, no ejecuta recetas.
- [ ] Medir un reporte simple en el ambiente de prueba y contrastarlo con el objetivo del SAD §10.

## Fuentes y especificaciones

Esta sección separa la procedencia del contrato del detalle operativo. Fuentes oficiales: [ERS V1, §3–5](<../../Documentación/ERS - Databi V1.pdf>) y [SAD V1, §5–11](<../../Documentación/SAD - databi V1.pdf>). Los PDF están fuera del repositorio y las rutas corresponden a la estructura local de DATABI.

- [Mapa global de features](../../docs/features/2026-11-28-Navegacion-de-features/requerimientos.md): fuente única de especificaciones del monorepo para FE y BE.
- [Guía de contribución](./CONTRIBUTING.md): convenciones de trabajo.
- [spec-generator skill](../../.github/skills/spec-generator/SKILL.md): procedure for creating and validating global feature specifications.
