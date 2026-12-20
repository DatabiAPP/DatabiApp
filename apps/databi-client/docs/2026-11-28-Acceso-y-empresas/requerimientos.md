# Requerimientos: Acceso y empresa activa

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Alcance, decisiones y contexto

La cuenta personal no concede acceso a una empresa. La interfaz mantiene un contexto activo para consultar datos y habilitar acciones; la autorización efectiva corresponde al [servidor](../../../../Servidor/docs/2026-11-28-Aislamiento-multiempresa/requerimientos.md). La política y el correo de cuenta se describen en [Autenticación y correo](../../../../Servidor/docs/2026-11-28-Autenticacion-y-correo/requerimientos.md).

Trazabilidad: ERS §3.1–3.4 y §3.10.

### Decisión aprobada: configuración avanzada y moneda por fuente

El [diseño transversal](../../../../Servidor/docs/2026-12-17-Configuracion-avanzada-empresa/requerimientos.md) está aprobado; su implementación y validación siguen en curso. La interfaz opera sobre la empresa activa y no conserva datos ni respuestas de otra empresa.

- La moneda base y las demás preferencias generales son por empresa. El servidor resuelve la moneda local por conexión; si no existe un dato verificable ni una declaración previa, el valor predeterminado aprobado es CRC. No presentar ese default como detección del origen. Preservar las declaraciones ya guardadas; no borrar ni convertir datos. Una declaración manual, si corresponde, se guarda por separado de la creación.
- La edición de moneda local corresponde al permiso efectivo `data_source:update` sobre la fuente y el tenant real que el Servidor resuelve desde ella; no requiere permiso de configuración empresarial. Una diferencia con la moneda base requiere aviso y confirmación explícita. Los cambios obsoletos se rechazan y piden recargar.
- La detección automática requiere un dato verificable; el valor CRC de respaldo no demuestra la moneda real del origen. No inventar conversiones por usar el default. Un fallo del guardado separado no revierte ni oculta la fuente creada.
- Configuración avanzada agrupa Parámetros obligatorios en una sección sin fusionar sus permisos ni guardado propios. Las personas que solo tienen el permiso de administrar esos parámetros deben conservar acceso a su sección.
- Presentar el origen como select, rotular **Multimoneda** y mover la explicación de moneda base y vínculos dirigidos a tooltips; no mostrar la explicación de dirección inversa.
- La acción de crear empresa reutiliza el botón responsive de Fuentes de datos: junto al título en escritorio y flotante en móvil. Agrupar las opciones monetarias y mantener navegación accesible por teclado.
- Mantener Desktop admitido y Online deshabilitado, conforme al contrato transversal. Reutilizar componentes, tokens, textos localizados y estados de carga, error y acceso denegado existentes. La interfaz no sustituye la autorización del servidor.

### Invitación y roles

- En **Gestión de usuarios**, la invitación preselecciona **Analista** cuando está disponible. Quien invita puede elegir otro rol permitido para la empresa; no cambian los permisos para invitar.
- El modal de asignación distingue las empresas del usuario de las que el operador puede asignarle. La búsqueda por nombre filtra ambas listas antes de paginarlas por separado, con cinco empresas por página. Las opciones de asignación pueden incluir empresas que no estén en el selector personal del operador.
- El Propietario con permisos de gestión de usuarios y de membresías globales puede vincular su propia cuenta a una empresa donde aún no tenga rol. El nuevo vínculo aparece en el selector sin recargar. No puede cambiar ni quitar su propio rol desde este flujo.
- El encabezado muestra la empresa activa y abre un selector con búsqueda y 10 empresas por página. La búsqueda abarca las empresas asignadas a la cuenta y vuelve a la primera página. El selector aplica la misma regla al Propietario de la app.
- En **Usuarios y roles de empresa**, la pestaña **Roles personalizados** lista los roles de la empresa activa, incluso los que no estén asignados. El Admin puede crearlos o editarlos con nombre y al menos un permiso delegable. Solo puede eliminar, previa confirmación, los roles sin usuarios asignados. La asignación se hace por separado desde **Usuarios de esta empresa → Cambiar rol**.

### Contraseñas

- El formulario de registro indica la fortaleza y las reglas incumplidas mediante `checkPassword` del paquete compartido. El servidor aplica la política; el cliente no es una frontera de seguridad.
- Las contraseñas nuevas tienen un mínimo de 12 caracteres y máximo de 72 bytes UTF-8. Las frases de 16 o más caracteres quedan exentas del requisito de clases de caracteres, no del resto de las [reglas compartidas](../../../../DATABI-SharedTypes/src/passwordPolicy.ts).
- Un inicio de sesión no vuelve a evaluar el cumplimiento de la contraseña existente. El cambio autenticado desde [Cuenta](<../../src/app/(dashboard)/cuenta/page.tsx>) y la recuperación aplican la política a la contraseña nueva.
