# Validación: Acceso, autenticación y empresas

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | [Requerimientos](requerimientos.md) | **Validación** | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Validación: Acceso y empresa activa

### Evidencia y criterios de aceptación

La evidencia parcial siguiente no cierra los criterios nuevos ni la matriz cruzada.

**Ejecución anterior:** `node --test tests\*.test.cjs` pasó 202/202, con advertencias de jsdom sobre etiqueta `search` y `DialogContent`; `npm run test:company-settings` pasó 31/31; `npx tsc --noEmit --pretty false` y lint focalizado pasaron. No consta el alcance exacto del lint.

**Comprobaciones parciales en Windows:** `node --test --test-reporter=dot tests\*.test.cjs` terminó correctamente; `npm run test:company-settings` pasó 37/37; `npx tsc --noEmit --pretty false` y ESLint focalizado en la página, configuración avanzada, moneda de fuente y servicio de empresa terminaron sin errores. En navegador local autenticado se revisaron perfil y configuración avanzada a 1024 × 768 y 390 × 844, sin guardar: la acción de creación se alineó junto al título en escritorio y flotó en móvil; en las posiciones observadas no cubrió Guardar ni hubo desbordamiento horizontal. Al volver al perfil apareció temporalmente un error de conexión en Provincia. No se completó el recorrido de guardado ni la matriz cruzada.

**Compilación:** `npm run build` falló porque Turbopack no resolvió el enlace local de `@ikxvxn/databi-sharedtypes`. `npx next build` terminó con Webpack y advertencias de lint en archivos ajenos al feature. Esto no sustituye la instalación limpia del paquete publicado.

#### Injerencia pendiente: configuración avanzada y edición de fuentes

- [ ] Verificar que la moneda base es empresarial y, después de crear una fuente, la moneda local aparece en su sección de conexión con guardado independiente. Simular sincronización en curso, completar la declaración luego y comprobar que la creación no se representa como atómica. Confirmar que declaraciones preexistentes sobreviven sin borrado ni conversión.
- [ ] Verificar que editar moneda local requiere `data_source:update` sobre el tenant real resuelto por el Servidor, no `company_settings:update`; probar permiso ausente, fuente ajena y tenant ajeno.
- [ ] Probar diferencia entre moneda local y base, aviso, confirmación explícita, cancelación, revisión optimista y rechazo de edición obsoleta con solicitud de recarga; un cambio de base o identidad no puede aceptar una confirmación obsoleta.
- [ ] Verificar que el servidor usa CRC por defecto cuando no existe moneda verificable ni declaración, sin presentar ese valor como detectado y sin sobrescribir declaraciones previas. Un fallo de guardado posterior no debe ocultar ni revertir la fuente.
- [ ] Confirmar que Parámetros obligatorios se integra dentro de la misma `Card` de Configuración avanzada sin botones individuales `Guardar configuración` y con un único botón `Guardar`, preservando permisos independientes (`company_required_parameters:manage` sin `company_settings:update`), despacho selectivo solo de secciones/tablas modificadas y manejo de fallos parciales sin pérdida de estado.
- [ ] Verificar la auditoría visual y de carga en navegador (`1280×800` y `390×844`): cero skeletons en títulos/pestañas/etiquetas estáticas, `Provincia`/`Cantón`/`Distrito` revelándose juntos sin dejar `Distrito` vacío tras recargar o navegar, botón de cabecera `Crear` (`Building2`), modal `Crear empresa` sin «Datos de la empresa» con subtítulo «Completa información de nueva empresa» y CTA `Crear`, tooltip `(i)` a la derecha de «Configuración avanzada» y eliminación total de los subtítulos redundantes de artículos y parámetros obligatorios.
- [ ] Verificar el origen como select, **Multimoneda** (con `<Switch>` shadcn adaptado a DATABI), tooltips de moneda base y vínculos dirigidos (`side="bottom"`), estados accesibles y cambio de empresa sin mostrar datos ni respuestas anteriores.
- [ ] Comprobar cabecera y acción de creación en escritorio y móvil, que la acción flotante no impida guardar, agrupación monetaria y navegación de pestañas con teclado.
- [ ] Ejecutar esta matriz, los criterios vigentes del paquete y la [validación cruzada](../2026-12-17-Configuracion-avanzada-empresa/validacion.md).

- **Confirmado en navegador (28 de noviembre de 2026, Costa Rica; dominio oficial):** aparecen ingreso por contraseña, opción Google y registro; se abrió el registro y la recuperación y se volvió al ingreso. `/login/select-business`, `/visor-datos` y `/reportes` redirigieron a `/login` sin sesión. No se enviaron formularios ni correos.
- **Pruebas locales:** los casos de localización, usuarios y permisos de `tests/authLocale.test.cjs` y `tests/createCompanyUser.test.cjs` pasaron.
- **Confirmado en navegador local (`localhost:3000`, sesión compartida):** el selector cambió entre dos empresas autorizadas. Al pasar de una empresa con datos a otra sin fuentes visibles en el visor, se restableció el selector de fuente y la tabla anterior desapareció.
- **No ejecutado:** ingreso completo controlado, restauración de la empresa al recargar y cambio durante una petición aún en curso.
- **Política de contraseñas:** `node --test tests/*.test.cjs` pasó (97/97) en Windows, Node.js 22, con SharedTypes local recompilado. [Localización de reglas](../../../apps/databi-client/tests/authLocale.test.cjs) y [formulario de Cuenta](../../../apps/databi-client/tests/createCompanyUser.test.cjs) cubren los mensajes y el rechazo de contraseñas débiles; no se modificaron credenciales reales.

## Backend (BE) — Validación: Aislamiento de datos por empresa

### Evidencia y criterios de aceptación

La evidencia histórica de esta página no se reejecutó para los criterios nuevos de edición de moneda por fuente; no valida ni cierra esta injerencia.

#### Injerencia pendiente: configuración avanzada

- **Roles personalizados (histórico — reemplazado por ámbito de `Compañía` en Fase 5):** la prueba inicial validaba aislamiento por empresa en un modelo previo por `companyId`; desde Fase 5 los roles viven por `Compañía` (`organizationId`) aplicando a todas sus empresas y manteniendo aislamiento estricto entre `Compañías` (verificado en `authorization.test.ts` 31/31 en [validación de Homogeneización](../2026-12-25-users-roles-permissions-ui-homogenization/validacion.md)).
- [ ] Verificar aislamiento de la configuración compartida entre conexiones del mismo tenant, acceso denegado entre tenants y permisos reales vigentes por operación. Ejecutar criterios existentes y [validación cruzada](../2026-12-17-Configuracion-avanzada-empresa/validacion.md); no ejecutado para esta propuesta.
- [ ] Verificar que la moneda local se edita solo con `data_source:update` efectivo sobre el tenant real resuelto desde la fuente, sin `company_settings:update`; probar IDs de tenant manipulados, fuente de otra empresa, permisos revocados y revisión obsoleta. No ejecutado para la decisión aprobada; requiere validación cruzada con [Observabilidad de sincronización](../2026-11-28-Observabilidad-de-sincronizacion/validacion.md).

- **Pruebas locales:** `npm test` pasó (203/203), incluidos `tests/authorization.test.ts` y `tests/session.test.ts`: denegación por defecto, revisiones de permisos, asignaciones separadas y resolución de fuentes de la misma empresa.
- **Confirmado en navegador:** sin sesión, selector, visor y reportes redirigieron a `/login` en el dominio oficial. En local, con una cuenta autorizada en dos empresas, el visor dejó de mostrar las filas de la primera al pasar a la segunda, y el reporte de clientes indicó que la segunda no tenía fuentes compatibles.
- **No ejecutado en navegador:** cambiar durante una petición en curso ni repetir consultas y descargas con un perfil autorizado en una sola empresa. El caso anterior verifica el cambio visible de contexto, no la denegación de acceso a recursos ajenos. No migrar ni borrar datos para esta validación.
- **Regresión de RBAC:** [authorization.test.ts](../../../apps/databi-server/tests/authorization.test.ts) cubre denegación por defecto, revisiones inmediatas, resolución del propietario, segregación entre empresas y fallo cerrado sin política. Pasó en la ejecución enfocada del merge (60/60 en total), con Node.js 22 y SharedTypes local compilado.
- [x] **Fases 5–6 verificadas (2026-12-26):** `authorization.test.ts` (**31/31**) y `authFlow.test.ts` (**7/7**) verificaron `Organization` en registro, limpieza de no verificados, roles por `Compañía`, eliminación de roles no-`admin` sin resurrección, orden determinístico, `excludeCompanyId` y aislamiento entre dos `Compañías` (ver detalle en [validación de Homogeneización](../2026-12-25-users-roles-permissions-ui-homogenization/validacion.md)).
- [x] **Fase 7 verificada (política central por `organizationId`, retiro de `PlatformAdmin`, RBAC puro y cuentas multi-`Compañía`):** `authorization.test.ts` (**32/32**), `authFlow.test.ts` (**7/7**), `loggersFeature.test.ts` (**44/44**), SharedTypes (`tsup --clean` `126.30 KB`), suites de cliente (`createCompanyUser.test.cjs`, `dataTable.test.cjs` **45/45**, `companyManagementHeader.test.cjs` **4/4**) y navegador en vivo (`1280x800` & `390x844`) verificaron `AuthorizationPolicy` central por `organizationId`, retiro de `PlatformAdmin` y endpoints obsoletos, RBAC puro con `>= 1 Administrador` por empresa y `Administrador` de solo lectura, `PendingCompanyInvitation` `409`, cuentas multi-`Compañía` (`activeCompanyId` y bloqueo de borrado exclusivo) y filtro `"Tipo"` (ver detalle en [validación de Homogeneización](../2026-12-25-users-roles-permissions-ui-homogenization/validacion.md)).

## Backend (BE) — Validación: Autenticación y correo de cuenta

### Evidencia y criterios de aceptación

- **Pruebas locales:** `npm test` pasó (203/203), con pruebas de ingreso/invitación, política de contraseñas, verificación y recuperación que no acreditan un proveedor real.
- **Confirmado en navegador:** se abrieron ingreso, registro y recuperación del despliegue oficial. No hubo envíos ni flujo autenticado. Para validar entrega, usar un buzón de prueba y comprobar expiración, rechazo de reutilización y respuesta genérica de recuperación.
- **Regresión del merge:** `node --import tsx --test` sobre [autenticación](../../../apps/databi-server/tests/authFlow.test.ts), [verificación](../../../apps/databi-server/tests/emailVerification.test.ts), [recuperación](../../../apps/databi-server/tests/passwordReset.test.ts), [guard](../../../apps/databi-server/tests/passwordGuard.test.ts) y las pruebas de autorización y sincronización: 60/60 en Windows, Node.js 22, redirigiendo el alias de SharedTypes al build local. No se verificaron DNS ni entrega del proveedor en un ambiente real.
