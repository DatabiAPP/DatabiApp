# Plan: Acceso, autenticación y empresas

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

**Plan** | [Requerimientos](requerimientos.md) | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Plan: Acceso y empresa activa

### Implementación vigente

1. El [formulario](../../../apps/databi-client/src/components/login/LoginForm.tsx) ofrece ingreso, registro y recuperación; el [registro](../../../apps/databi-client/src/components/login/RegisterForm.tsx) muestra la evaluación de la contraseña antes de enviarla.
2. La [sincronización](../../../apps/databi-client/src/hooks/useInitialSessionSync.ts) obtiene la sesión inicial y el [selector](../../../apps/databi-client/src/app/login/select-business/page.tsx) permite elegir empresa.
3. El [estado de autenticación](../../../apps/databi-client/src/store/authSlice.ts) expone la empresa activa a las vistas; la administración de usuarios y roles consume la autorización del servidor.

### Implementación en curso: configuración avanzada

1. [ ] Mantener la moneda base en la configuración de empresa y resolver la moneda local por fuente en el servidor; usar CRC si no hay declaración ni dato verificable, preservando valores existentes.
2. [ ] Integrar Parámetros obligatorios dentro de Configuración avanzada, conservando su permiso, estado y guardado independiente.
3. [ ] Representar el origen con un select, **Multimoneda** con el énfasis acordado y explicaciones de moneda base/vínculos dirigidos en tooltips.
4. [ ] Aplicar estados de permiso, tenant, revisión optimista, rechazo de ediciones obsoletas, aviso de diferencias y confirmación explícita según el [plan transversal](../2026-12-17-Configuracion-avanzada-empresa/plan.md); no confiar la autorización a la interfaz ni simular detección o atomicidad.
5. [ ] Validar cambio de empresa, conservación de datos y declaraciones, errores y estados accesibles; ejecutar también los criterios existentes de este paquete y de las jurisdicciones afectadas.
6. [ ] Reutilizar la acción responsive de la cabecera y ordenar opciones de moneda con navegación accesible, verificando escritorio y móvil.

### Pendientes visuales y de consistencia — Gestión de empresas

#### Completados tras estudio comparativo en vivo (Reportes, Registros, Parámetros y Modern Web Guidance)

1. [x] **[Crítica]** Añadir `<DialogTitle className="sr-only">` y `<DialogDescription className="sr-only">` con subtítulo limpio (sin `<span>` dentro de `<p>`) en [CreateCompanyDialog](../../../apps/databi-client/src/components/companies/CreateCompanyDialog.tsx) para eliminar el `ConsoleError` de Radix y asegurar el nombre accesible del diálogo.
2. [x] **[Alta]** Alinear **Perfil de empresa** en [gestion-de-empresas/page.tsx](<../../../apps/databi-client/src/app/(dashboard)/centro-de-ajustes/gestion-de-empresas/page.tsx>) al patrón de tarjetas DATABI (`p-4 gap-4`, `<SubseccionTitleGroup>` con icono `--databi-primary` + `<Separator />`, `pb-20 md:pb-4` solo móvil y fila de 3 columnas `Provincia` / `Cantón` / `Distrito` sin espacio huérfano).
3. [x] **[Alta]** Unificar botones primarios de guardado/creación al estilo `.btn-primary` (`40px`, vía `ActionButton variant="primary"`) en **Perfil**, **Crear empresa**, **Configuración avanzada** y **Parámetros obligatorios**, y aplicar borde rojo semántico (`ActionButton variant="outline" color="danger" className="h-10"`) al botón `Cancelar` de `CreateCompanyDialog` igualando altura (`40px`).
4. [x] **[Media]** Migrar `<label class="grid gap-2">` envolventes a `<Label data-slot="label">` hermano (`htmlFor`/`id`) en **Perfil** y **Crear empresa**, añadiendo `autoComplete`, `inputMode="numeric"`, validación progresiva (`blur`/`submit`, limpieza en `input`) y foco automático al primer campo inválido.
5. [x] **[Media]** Sustituir el spinner inline dentro del `SelectTrigger` deshabilitado de `Provincia` / `Cantón` / `Distrito` por `Skeleton h-9 w-full` con `role="status"` accesible; conservar `Guardar configuración avanzada` habilitado para validar en `submit` y `Guardar configuración` en `Parámetros obligatorios` deshabilitado sin cambios.
6. [x] **[Media]** Aplicar estándares de **Modern Web Guidance** en animaciones: clase `.databi-reveal` compositor-only (`opacity`/`transform`) con `@starting-style` y `prefers-reduced-motion` (opt-in espacial en `no-preference` + fade corto `100ms` en `reduce`).
7. [x] **[Baja]** Igualar alturas de checkboxes (`min-h-9` escritorio / `[@media(pointer:coarse)]:min-h-11` táctil) y agrupar `Datos de la empresa` en `CreateCompanyDialog` en subtarjeta `rounded-lg border p-4` con `<SubseccionTitleGroup>` + `<Separator />`.

#### Completados de carga inicial, transiciones, botones de acción, colapsables y concisión en Gestión de empresas

1. [x] **[Crítica]** Eliminar el falso estado vacío (`"Selecciona una empresa…"`) y el salto en 3 fases durante la hidratación inicial en [gestion-de-empresas/page.tsx](<../../../apps/databi-client/src/app/(dashboard)/centro-de-ajustes/gestion-de-empresas/page.tsx>), manteniendo `SeccionTitleGroup` y el marco estables, skeletons fieles (`2 / 2 / 3 / 1` + pie anclado en Perfil; secciones reales en `CompanyAdvancedSettingsTab`; 2 filas colapsadas `min-h-14` en `CompanyRequiredParametersTab`) y fade-in `.databi-reveal`.
2. [x] **[Alta]** Alinear botones de acción en [CompanyAdvancedSettingsTab](../../../apps/databi-client/src/components/companies/CompanyAdvancedSettingsTab.tsx) al estándar `ActionButton` (`36px` `h-9`): **`Agregar vínculo`** (`ActionButton variant="outline" color="primary" icon={<Plus />}`), **`Quitar vínculo`** (`ActionButton variant="outline" color="danger" icon={<Trash2 />}`), `Reintentar`, `Recargar` y `Quitar parámetro`.
3. [x] **[Alta]** Eliminar el salto horizontal de `15px` al alternar pestañas aplicando `[scrollbar-gutter:stable]` en `<SidebarInset>` (`(dashboard)/layout.tsx`), asegurar fade-in en cada cambio de pestaña en [tabs.tsx](../../../apps/databi-client/src/components/ui/tabs.tsx) (`data-[state=active]:animate-in`) y añadir `motion-reduce:animate-none` en [skeleton.tsx](../../../apps/databi-client/src/components/ui/skeleton.tsx).
4. [x] **[Alta]** Iniciar colapsados por defecto (`useState(false)`) los elementos de [CompanyRequiredParametersTab](../../../apps/databi-client/src/components/companies/CompanyRequiredParametersTab.tsx) (`Cliente` y `Artículos`), manteniendo el resumen de obligatorios en la cabecera (y ajustadas pruebas en `createCompanyUser.test.cjs`).
5. [x] **[Media]** Reducir verbosidad y subtítulos redundantes: retirado `"Datos de la empresa"` en la tarjeta de Perfil, acortada a 1 línea la descripción de **Parámetros obligatorios**, simplificado `createCompanyDescription` en `es.ts`, movida la ayuda de `Tipos de artículos habilitados` a un tooltip `(i)` con `itemTypesHelpLabel`, igualada la línea base `min-h-6` entre `Monedas utilizadas` y `Moneda base`, y añadido `px-2` al trigger de `ExpandableListItem` para respirar el focus ring.
6. [x] **[Media]** Envolver estados vacíos, sin perfil y acceso denegado de `gestion-de-empresas/page.tsx` en `Card` + `EmptyState` / `DismissibleNotice`, retirar `h2` redundante en modo solo-parámetros y reutilizar `locale.common.close`.

#### Pendientes de auditoría profunda en vivo (carga, layout unificado, copy y shadcn)

1. [ ] **[Crítica — Carrera geográfica y carga atómica]** Corregir en [useGeoData.ts](../../../apps/databi-client/src/hooks/useGeoData.ts) y [geoSlice.ts](../../../apps/databi-client/src/store/geoSlice.ts) el bug que vuelve a ejecutar `setSelectedProvincia` al resolver `cantonsByProvincia` y vacía `distritos` (dejando `Distrito` en blanco tras recargar); mantener `Provincia`, `Cantón` y `Distrito` en `Skeleton h-9` sincronizado hasta que los 3 catálogos necesarios estén cargados y revelarlos juntos con `.databi-reveal` en [CompanyBusinessProfileFields](../../../apps/databi-client/src/components/companies/CompanyBusinessProfileFields.tsx).
2. [ ] **[Alta — Skeletons solo sobre datos dinámicos]** Eliminar skeletons de títulos, pestañas y etiquetas estáticas en `CompanyManagementLoading` ([gestion-de-empresas/page.tsx](<../../../apps/databi-client/src/app/(dashboard)/centro-de-ajustes/gestion-de-empresas/page.tsx>)), [CompanyAdvancedSettingsTab](../../../apps/databi-client/src/components/companies/CompanyAdvancedSettingsTab.tsx) y [CompanyRequiredParametersTab](../../../apps/databi-client/src/components/companies/CompanyRequiredParametersTab.tsx): renderizar de inmediato `TabsList`, `<SubseccionTitleGroup>`, nombres de tabla (`Cliente`, `Artículos`) y `<Label>` reales, aplicando `Skeleton` únicamente a los campos/valores dependientes del servidor (cero salto vertical de `55px`).
3. [ ] **[Alta — Contenedor único y botón único `Guardar` (injerencia dual-spec)]** Integrar **Parámetros obligatorios** dentro de la misma `Card` de `General y conexiones`, `Monedas` y `Tipos de artículos habilitados` (separados por `<Separator />`), retirar los botones individuales `Guardar configuración` por tabla y consolidar en un único botón **`Guardar`** (reemplazando `"Guardar cambios"`, y alineando `"Guardar datos"` → `"Guardar"` en Perfil). Mantener permisos independientes (`company_settings:update` vs `company_required_parameters:manage`), despacho selectivo solo de secciones/tablas con cambios y manejo explícito de fallos parciales (coordinado con [Configuración avanzada](../2026-12-17-Configuracion-avanzada-empresa/plan.md) y [Parámetros obligatorios](../2026-11-29-Parametros-obligatorios-por-empresa/plan.md)).
4. [ ] **[Alta — Estándar de botón `Crear`, modal `Crear empresa` y limpieza de textos]**
   - Cabecera de `gestion-de-empresas/page.tsx`: rotular el botón de acción **`Crear`** (1 palabra, icono `Building2`, `aria-label="Crear empresa"`, alineado con `Agregar` en Parámetros y Fuentes de datos).
   - [CreateCompanyDialog](../../../apps/databi-client/src/components/companies/CreateCompanyDialog.tsx): actualizar subtítulo a **`"Completa información de nueva empresa"`**, eliminar la subcabecera redundante `"Datos de la empresa"` (`SubseccionTitleGroup` + `Separator`), rotular el CTA **`Crear`** y verificar cierre inmediato con `Escape`.
   - `Configuración avanzada`: mover `"Estas opciones se aplican a todas las conexiones de la empresa."` a un tooltip `(i)` hermano a la derecha de **Configuración avanzada** (fuera del `<button>` del tab), y borrar por completo `"Los tipos deshabilitados se ocultan, pero su histórico se conserva."` (sin subtítulo ni tooltip) y `"Parámetros requeridos por tabla tras importar desde QuickBooks."`.
5. [ ] **[Media — Primitivas shadcn adaptadas a DATABI]** Adoptar `<Switch>` de shadcn para **Multimoneda**, `<Alert>` para avisos `mismatch`/`staleNames`, primitivas `Field`/`FieldGroup`/`FieldSet`/`FieldLegend` y `<Checkbox>` sobre Radix (`@radix-ui/react-checkbox`), armonizando además el estado habilitado/dirty de `Guardar`.

#### Completados visuales y de homogeneización con páginas de referencia

1. [x] **[Alta]** Homogeneizado el botón `Crear empresa` en [gestion-de-empresas/page.tsx](<../../../apps/databi-client/src/app/(dashboard)/centro-de-ajustes/gestion-de-empresas/page.tsx>) usando el icono de dominio (`Building2`) como en **Parámetros** (`Sliders`) y **Fuentes de datos** (`DatabaseZap`), y pulido el espaciado óptico icono-texto (`pl-3 pr-4`) + `motion-reduce:transition-none` en [ActionButton](../../../apps/databi-client/src/components/ui/action-button.tsx).
2. [x] **[Alta]** Corregido el espaciado y alineación de **Monedas** en [CompanyAdvancedSettingsTab](../../../apps/databi-client/src/components/companies/CompanyAdvancedSettingsTab.tsx): título centrado verticalmente con `Multimoneda` (`delta = 0px`), `gap-3` igualado con `Tipos de artículos habilitados`, `Monedas utilizadas` convertido a `role="group"` + `<Label>` (`delta = 0px` de controles en `y = 486` y de centros de fila de etiquetas en `y = 468`) y tooltips `(i)` en `side="bottom" align="start"` sin tapar `CRC`/`USD`.
3. [x] **[Baja]** Reemplazado `text.closeNotice` por `locale.common.close` en [CreateCompanyDialog](../../../apps/databi-client/src/components/companies/CreateCompanyDialog.tsx) y retirado `closeNotice` de [es.ts](../../../apps/databi-client/src/i18n/es.ts).

#### Pendientes de reuso de componentes, textos y localización (ordenados por urgencia)

1. [x] **[Crítica]** Corregir `<html lang="es">` y `metadata` (`DATABI`) en [layout.tsx](../../../apps/databi-client/src/app/layout.tsx), localizar segmentos con tildes en [DynamicBreadcrumb](../../../apps/databi-client/src/components/dynamicBreadcrumb.tsx) (`Gestión de empresas`, `Gestión de usuarios`, `Parámetros`) y desambiguar los alias duplicados `clientType` y `customerType` (`"Tipo de Cliente"` vs `"Clasificación de cliente"`) en [tableAliases.ts](../../../packages/sharedtypes/src/tableAliases.ts).
2. [x] **[Alta]** Adoptar en [CompanyRequiredParametersTab](../../../apps/databi-client/src/components/companies/CompanyRequiredParametersTab.tsx) el checklist buscable [ColumnSelectionChecklist](../../../apps/databi-client/src/components/columnVisibility/ColumnSelectionChecklist.tsx) (actualizado a `<Checkbox>`, `font-normal` y botones `ListChecks`/`ListX`) dentro de tarjetas colapsables [ExpandableListItem](../../../apps/databi-client/src/components/expandableListItem.tsx) con conteo de obligatorios activos.
3. [x] **[Alta]** Modales de usuarios y roles convergidos sobre shells compartidos en Fases 1–6 ([plan de Usuarios/Roles](../2026-12-25-users-roles-permissions-ui-homogenization/plan.md)); refinamientos de guardado en lote (`Guardar`), estados vacíos y etiquetas de filtro planificados en Fase 7 (`TODO-40`, `TODO-41`).
4. [x] **[Media]** Eliminar la triple repetición textual de `"Configuración avanzada"` (`General y conexiones` + CTA `Guardar cambios`), reutilizar [DetailField](../../../apps/databi-client/src/components/appModals/DetailField.tsx) en **Otros negocios asociados**, reutilizar [NumericInput](../../../apps/databi-client/src/components/login/NumericInput.tsx) en `CompanyBusinessProfileFields` y evitar flash de skeleton en `Provincia` con `forceMount` en la pestaña Perfil. (Pendiente menor: depurar `closeNotice` y claves huérfanas de fuentes en [es.ts](../../../apps/databi-client/src/i18n/es.ts).)

#### Pendientes visuales auditados en páginas hermanas de Centro de ajustes

1. [x] **[Crítica — `roles-de-usuario` → consolidado en `/centro-de-ajustes/roles-y-permisos`]** Resuelto en Fases 1–5 (redirección activa, `CreateCompanyRoleDialog` sobre `StandardModalContent` + `RolePermissionGroups`, sin slug `company-<id>` crudo).
2. [x] **[Alta — `roles-de-usuario` → consolidado en `/centro-de-ajustes/roles-y-permisos`]** Resuelto en Fases 1–3 (`Card`, `EntityListCard`, `SeccionTitleGroup`).
3. [x] **[Alta — `gestion-de-usuarios` → consolidado en `/centro-de-ajustes/usuarios`]** Resuelto en Fases 1–6 (tabla única `DataViewer`, menú `Más acciones → Usuarios`, modales sobre `StandardModalContent`/`SearchableListModalContent`).
4. [ ] **[Alta — `retencion-de-registros-de-actividad`]** Pasar el formulario de caja media-pantalla a `Card` de ancho completo (`p-4 gap-4`) con `<SubseccionTitleGroup balancedSpacing />` + `<Separator />`, `<Label>` + `<Input>` de shadcn, `DismissibleNotice` y botón `Guardar retención` alineado a la derecha (`ActionButton variant="primary"`).
5. [x] **[Alta — `matriz-de-permisos` → consolidado en `/centro-de-ajustes/roles-y-permisos`]** Resuelto en Fases 1–3 (lista unificada `EntityListCard` + `RolePermissionGroups`).
6. [x] **[Baja — `fuentes-de-datos`]** Resuelto (`aria-label` con nombre real y `"QuickBooks Desktop"`).

#### Completados previamente

1. [x] **[Crítica]** Corregir desbordamiento horizontal en [CompanyAdvancedSettingsTab](../../../apps/databi-client/src/components/companies/CompanyAdvancedSettingsTab.tsx) (`min-w-0` en `<fieldset>` / `grid` / `Card` y ancho acotado `max-w-md` en `Moneda base`) para que nunca se corte el botón «Guardar».
2. [x] **[Alta]** Rediseñar jerarquía tipográfica y densidad de `CompanyAdvancedSettingsTab` y `CompanyRequiredParametersTab` fiel a DATABI: quitar exceso de `font-semibold` en labels/selects/checkboxes (usar `<Label>` uniforme y `font-normal` en opciones), usar `<SubseccionTitleGroup>` + iconos `--databi-primary` + `<Separator />`, y compactar rejillas de artículos y parámetros (`sm:grid-cols-2 lg:grid-cols-3`, icono `Table2` por tabla, ancho máximo proporcionado).
3. [x] **[Alta]** Alinear [CreateCompanyDialog](../../../apps/databi-client/src/components/companies/CreateCompanyDialog.tsx) al protocolo de [Modales y diálogos](../2026-12-01-Modales-y-dialogos/requerimientos.md) (`SeccionTitleGroup`, encabezado/pie fijos, cuerpo desplazable, `w-[95vw] sm:w-full`).
4. [x] **[Alta]** Envolver estados vacíos, sin empresa, error y acceso denegado de [gestion-de-empresas/page.tsx](<../../../apps/databi-client/src/app/(dashboard)/centro-de-ajustes/gestion-de-empresas/page.tsx>) en la estructura estándar (`SeccionTitleGroup` + `Card` + `EmptyState`/`DismissibleNotice`).
5. [x] **[Alta]** Unificar `DismissibleNotice` y `<LoaderCircle className="size-4 animate-spin" />` en los guardados de `CompanyAdvancedSettingsTab` y `CompanyRequiredParametersTab`.
6. [x] **[Media]** Ajustar espaciado (`gap-4`), separar la tarjeta de negocios adicionales, añadir skeleton de pestañas, aplicar transiciones suaves con `motion-reduce` y extraer primitivas compartidas [Tabs](../../../apps/databi-client/src/components/ui/tabs.tsx) y [Checkbox](../../../apps/databi-client/src/components/ui/checkbox.tsx) reutilizadas en Gestión de empresas y `roles-de-usuario`.
7. [x] **[Media]** Unificar hover en tarjetas seleccionables y estilo accesible de `TooltipTrigger`.
8. [x] **[Baja]** Sustituir `LoadingState` interno por `Skeleton` proporcional, animar aparición de vínculos/avisos y usar botón `Trash2` con tooltip para eliminar vínculos de moneda.

## Backend (BE) — Plan: Aislamiento de datos por empresa

### Implementación vigente

1. [Autenticación](../../../apps/databi-server/middlewares/requireAuth.ts) resuelve la identidad y el contexto desde la sesión.
2. El [middleware de autorización](../../../apps/databi-server/middlewares/authorization.ts) delega a la [fachada](../../../apps/databi-server/services/companyAuthorizationFacade.ts) la resolución de empresa, la pertenencia del recurso y la decisión de permiso.
3. La [conexión de tenant](../../../apps/databi-server/utils/tenantConnection.ts) abre la base de datos identificada por `Company.dataDbName`, con nombre por defecto `tenant_<companyId>`.
4. El [servicio de autorización](../../../apps/databi-server/services/authorizationService.ts) administra asignaciones y revisiones de la política; las [rutas de reportes](../../../apps/databi-server/routes/reportRoutes.ts) declaran el permiso por operación.

### Injerencia aprobada, pendiente de validación

1. [ ] Verificar edición de moneda local con `data_source:update` resolviendo tenant y propietario desde la fuente persistida, sin confiar en el tenant del cliente ni requerir `company_settings:update`.
2. [ ] Rechazar fuente ajena y tenant incorrecto; probar permisos ausentes/revocados y revisión obsoleta. Validar junto con [fuentes](../2026-11-28-Observabilidad-de-sincronizacion/plan.md) y [Configuración avanzada](../2026-12-17-Configuracion-avanzada-empresa/plan.md).

### Implementación completada (Fases 5–6) y pendiente (Fase 7): modelo `Cuenta = Compañía → Empresas`, política central y RBAC puro

1. [x] Introducido el modelo `Organization` (`Compañía`) creado automáticamente al registrar una cuenta (`authService.registerUserAccount`), vinculando cada `Company` (`empresa`) y `User` mediante `organizationId` (Fases 5–6; ver [plan de Homogeneización](../2026-12-25-users-roles-permissions-ui-homogenization/plan.md) `TODO-22b`, `TODO-28`).
2. [x] Migrado `AuthorizationRole` al ámbito de **`Compañía`** (`{ organizationId, key }`) con 4 roles base (`Administrador`, `Empresario`, `Empleado`, `Analista`), eliminación de roles no-`admin` sin asignaciones y orden determinístico en `listCompanyAssignments` (`TODO-23`, `TODO-25`).
3. [x] Acotados `GET /authorization/users`, `excludeCompanyId` y `memberships[]` al `organizationId` derivado en servidor (`TODO-25`, `TODO-28`).
4. [ ] **Fase 7 (`TODO-42`):** Mover `AuthorizationPolicy` a la BD central por `organizationId` (fuente única de verdad por `Compañía`), retirar `PlatformAdmin` y endpoints globales obsoletos incorporando el grupo de recursos `organization` (`Compañía`) en la matriz (`create_company`, `manage_roles`, `manage_users`, `manage_other_companies`), mantener `Administrador` fijo/solo lectura en permisos, aplicar RBAC puro sin bloqueos ocultos sobre permisos (único candado: `>= 1 Administrador` por empresa; `Administrador` puede asignar otro `Administrador`; alcance a empresas hermanas solo por membresía o `organization:manage_other_companies`), soportar cuentas multi-`Compañía` (`POST /company` sobre la `Compañía` de la empresa activa) y validar `PendingCompanyInvitation` antes de eliminar roles.
5. [ ] **Endurecimiento `roles-facade`, gobernanza fail-closed y observador `X-Databi-Authz-Rev` (2026-12-27):** cerrar las vulnerabilidades `VULN-01`–`VULN-12`, exigir tokens `AuthorizedCompanyScope` emitidos por `companyAuthorizationFacade` en mutaciones de dominio, auditar el 100 % de rutas Express en CI (`ENDPOINT_GOVERNANCE_MANIFEST`) y emitir `Organization.authzRevision` (`X-Databi-Authz-Rev`) conforme a [RBAC, facade, and audit governance](../2026-12-27-rbac-facade-and-audit-governance/plan.md).

## Backend (BE) — Plan: Autenticación y correo de cuenta

### Implementación vigente

1. Las [rutas de autenticación](../../../apps/databi-server/routes/authRoutes.ts) exponen ingreso local, Google, sesión y cierre de sesión.
2. [Verificación](../../../apps/databi-server/services/emailVerificationService.ts) gestiona la comprobación de correo; las rutas también aceptan invitaciones.
3. [Recuperación](../../../apps/databi-server/services/passwordResetService.ts) emite y consume tokens de restablecimiento; el [mailer](../../../apps/databi-server/utils/mailer.ts) entrega los mensajes de cuenta cuando está configurado.
4. [Configuración del transporte](../../../apps/databi-server/utils/mailer.ts): Resend utiliza `RESEND_API_KEY` y `EMAIL_FROM`; `EMAIL_PROVIDER=gmail-smtp` utiliza `GMAIL_USER` y `GMAIL_APP_PASSWORD`. Los secretos pertenecen al ambiente de ejecución; los enlaces usan el frontend configurado.
