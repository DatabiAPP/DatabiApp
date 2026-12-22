# Requerimientos: Acceso, autenticación y empresas

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | **Requerimientos** | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Requerimientos: Acceso y empresa activa

### Alcance, decisiones y contexto

La cuenta personal no concede acceso a una empresa. La interfaz mantiene un contexto activo para consultar datos y habilitar acciones; la autorización efectiva corresponde al servidor. La política y el correo de cuenta se describen en Autenticación y correo.

Trazabilidad: ERS §3.1–3.4 y §3.10.

#### Decisión aprobada: configuración avanzada y moneda por fuente

El [diseño transversal](../2026-12-17-Configuracion-avanzada-empresa/requerimientos.md) está aprobado; su implementación y validación siguen en curso. La interfaz opera sobre la empresa activa y no conserva datos ni respuestas de otra empresa.

- La moneda base y las demás preferencias generales son por empresa. El servidor resuelve la moneda local por conexión; si no existe un dato verificable ni una declaración previa, el valor predeterminado aprobado es CRC. No presentar ese default como detección del origen. Preservar las declaraciones ya guardadas; no borrar ni convertir datos. Una declaración manual, si corresponde, se guarda por separado de la creación.
- La edición de moneda local corresponde al permiso efectivo `data_source:update` sobre la fuente y el tenant real que el Servidor resuelve desde ella; no requiere permiso de configuración empresarial. Una diferencia con la moneda base requiere aviso y confirmación explícita. Los cambios obsoletos se rechazan y piden recargar.
- La detección automática requiere un dato verificable; el valor CRC de respaldo no demuestra la moneda real del origen. No inventar conversiones por usar el default. Un fallo del guardado separado no revierte ni oculta la fuente creada.
- Configuración avanzada agrupa Parámetros obligatorios en una sección sin fusionar sus permisos ni guardado propios. Las personas que solo tienen el permiso de administrar esos parámetros deben conservar acceso a su sección.
- Presentar el origen como select, rotular **Multimoneda** y mover la explicación de moneda base y vínculos dirigidos a tooltips; no mostrar la explicación de dirección inversa.
- La acción de crear empresa reutiliza el botón responsive de Fuentes de datos: junto al título en escritorio y flotante en móvil. Agrupar las opciones monetarias y mantener navegación accesible por teclado.
- Mantener Desktop admitido y Online deshabilitado, conforme al contrato transversal. Reutilizar componentes, tokens, textos localizados y estados de carga, error y acceso denegado existentes. La interfaz no sustituye la autorización del servidor.

#### Invitación y roles

- En **Gestión de usuarios**, la invitación preselecciona **Analista** cuando está disponible. Quien invita puede elegir otro rol permitido para la empresa; no cambian los permisos para invitar.
- El modal de asignación distingue las empresas del usuario de las que el operador puede asignarle. La búsqueda por nombre filtra ambas listas antes de paginarlas por separado, con cinco empresas por página. Las opciones de asignación pueden incluir empresas que no estén en el selector personal del operador.
- El Propietario con permisos de gestión de usuarios y de membresías globales puede vincular su propia cuenta a una empresa donde aún no tenga rol. El nuevo vínculo aparece en el selector sin recargar. No puede cambiar ni quitar su propio rol desde este flujo.
- El encabezado muestra la empresa activa y abre un selector con búsqueda y 10 empresas por página. La búsqueda abarca las empresas asignadas a la cuenta y vuelve a la primera página. El selector aplica la misma regla al Propietario de la app.
- En **Usuarios y roles de empresa**, la pestaña **Roles personalizados** lista los roles de la empresa activa, incluso los que no estén asignados. El Admin puede crearlos o editarlos con nombre y al menos un permiso delegable. Solo puede eliminar, previa confirmación, los roles sin usuarios asignados. La asignación se hace por separado desde **Usuarios de esta empresa → Cambiar rol**.

#### Contraseñas

- El formulario de registro indica la fortaleza y las reglas incumplidas mediante `checkPassword` del paquete compartido. El servidor aplica la política; el cliente no es una frontera de seguridad.
- Las contraseñas nuevas tienen un mínimo de 12 caracteres y máximo de 72 bytes UTF-8. Las frases de 16 o más caracteres quedan exentas del requisito de clases de caracteres, no del resto de las [reglas compartidas](../../../packages/sharedtypes/src/passwordPolicy.ts).
- Un inicio de sesión no vuelve a evaluar el cumplimiento de la contraseña existente. El cambio autenticado desde [Cuenta](<../../../apps/databi-client/src/app/(dashboard)/cuenta/page.tsx>) y la recuperación aplican la política a la contraseña nueva.

## Backend (BE) — Requerimientos: Aislamiento de datos por empresa

### Alcance, decisiones y contexto

Una sesión no otorga acceso a todas las empresas: la asignación y los permisos se verifican por empresa. Los datos del tenant se resuelven por su base de datos, no por una base fija en el cliente. La limpieza o migración de datos históricos no se considera validada por el diseño actual. Véase empresa activa.

Trazabilidad: ERS §3.2–3.3 y §3.10.

#### Autorización y fachada RBAC

- `Company` es el tenant. Los [modelos de autorización](../../../apps/databi-server/models/authorizationModels.ts) mantienen una asignación por par usuario/empresa y revisiones de la matriz. Sin asignación, concesión o política disponible se deniega el acceso. Los privilegios de plataforma son independientes de los roles de empresa.
- La [fachada](../../../apps/databi-server/services/companyAuthorizationFacade.ts) verifica los recursos de la empresa objetivo antes de dar acceso. El permiso se asigna a una operación, no al verbo HTTP: el catálogo de reportes requiere `report:read`, la ejecución y los años comparables `report:run`, y la exportación `report:export`. Plantillas y archivos usan permisos propios.
- Una revisión de concesiones para acciones existentes se aplica en ejecución. Incorporar una acción nueva requiere declararla en el [contrato compartido](../../../packages/sharedtypes/src/authorization.ts), vincularla a la ruta y comprobarla con pruebas. La matriz activa no se duplica como una tabla fija en la documentación ni en el Cliente.
- El Cliente consulta permisos efectivos para su empresa activa. La interfaz no reemplaza la decisión del Servidor. Esta versión no implementa permisos por creador, por proyecto o por cada fuente como política independiente.
- En compilaciones sin el recurso `log`, las concesiones almacenadas de ese recurso se conservan en la política compartida, pero no se devuelven ni aplican como permisos efectivos y no bloquean otros recursos. Las demás concesiones no reconocidas siguen provocando un fallo cerrado.
- El Admin de empresa crea, edita y elimina roles personalizados dentro de su empresa, sin alterar la matriz global. Los permisos se limitan a los delegables vigentes de Admin; editar un rol cambia los permisos efectivos de sus usuarios. El servidor rechaza la eliminación si existe al menos una asignación al rol. No se delega la administración de membresías o de la empresa por medio de estos roles.
- La transacción de roles personalizados consulta la política del tenant y modifica los registros centrales mediante el mismo cliente MongoDB. El despliegue requiere que la base central y las de empresas estén en el mismo clúster, con transacciones entre bases y acceso de lectura y escritura de la cuenta central a las bases de empresas; esta topología fue confirmada por el usuario.
- Los reportes no aplican restricciones por representante de ventas. El acceso sigue limitado por los permisos del rol y por la empresa de la fuente.

#### Injerencia aprobada: moneda local por fuente

La [configuración avanzada](../2026-12-17-Configuracion-avanzada-empresa/requerimientos.md) deja la moneda base en el ámbito empresarial y sitúa la moneda local en cada conexión. Editar ese dato exige `data_source:update` sobre la fuente; no exige `company_settings:update`. El Servidor resuelve fuente, empresa propietaria y tenant desde los registros persistidos, verifica el permiso efectivo de esa empresa y rechaza fuente o tenant ajeno, aunque el Cliente envíe un ID diferente. Aplicar revisión optimista y denegar ediciones obsoletas sin sobrescribir declaraciones de otras fuentes.

#### Contrato del perfil de empresa

- La lectura y la edición del perfil proyectan [`CompanyProfileResponse`](../../../packages/sharedtypes/src/companyContracts.ts), con `id` en la empresa y `_id` textual en los negocios. El [servicio](../../../apps/databi-server/services/companyService.ts) conserva la forma de creación y listado por separado. La consulta de negocios devuelve un arreglo; su creación devuelve el perfil actualizado. El [servicio del Cliente](../../../apps/databi-client/src/api/companyService.ts) consume estas formas compartidas.
- El [schema de empresa](../../../apps/databi-server/schemas/company.ts) reutiliza el [patrón de identificación costarricense](../../../packages/sharedtypes/src/costaRicanIdNumber.ts) de ocho dígitos. El Cliente usa el mismo patrón; cada capa conserva su tratamiento de espacios y sus mensajes. El teléfono tiene su propia validación.

## Backend (BE) — Requerimientos: Autenticación y correo de cuenta

### Alcance, decisiones y contexto

El registro personal no asigna permisos de empresa. Las respuestas de autenticación se marcan sin caché; recuperación y verificación usan tokens con expiración y consumo de un solo uso. El correo de cuenta no implementa envío de reportes.

Trazabilidad: ERS §3.1–3.4.

#### Política de cuenta y entrega

- El [guard de contraseñas](../../../apps/databi-server/utils/passwordGuard.ts) aplica las reglas de SharedTypes al alta y a las contraseñas nuevas. El [cambio autenticado](../../../apps/databi-server/routes/authRoutes.ts) y la recuperación son flujos distintos. La política no se reaplica al iniciar sesión con una contraseña existente.
- El [mailer](../../../apps/databi-server/utils/mailer.ts) usa Resend por defecto y admite Gmail SMTP. Mantener remitente y secretos separados por ambiente; las pruebas locales usan un transporte simulado. En desarrollo sin credenciales se puede registrar un enlace en vez de enviarlo; no se toma eso como entrega.
- La invitación no incluye una contraseña inicial: la cuenta y la asignación se crean al aceptar el enlace y establecer una contraseña. Un aviso por DNS no equivale a comprobar el buzón; lo confirma el uso del enlace. La autorización de la invitación pertenece al paquete de aislamiento.
