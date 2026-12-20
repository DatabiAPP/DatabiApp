# Validación: Acceso y empresa activa

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Evidencia y criterios de aceptación

La evidencia parcial siguiente no cierra los criterios nuevos ni la matriz cruzada.

**Ejecución anterior:** `node --test tests\*.test.cjs` pasó 202/202, con advertencias de jsdom sobre etiqueta `search` y `DialogContent`; `npm run test:company-settings` pasó 31/31; `npx tsc --noEmit --pretty false` y lint focalizado pasaron. No consta el alcance exacto del lint.

**Comprobaciones parciales en Windows:** `node --test --test-reporter=dot tests\*.test.cjs` terminó correctamente; `npm run test:company-settings` pasó 37/37; `npx tsc --noEmit --pretty false` y ESLint focalizado en la página, configuración avanzada, moneda de fuente y servicio de empresa terminaron sin errores. En navegador local autenticado se revisaron perfil y configuración avanzada a 1024 × 768 y 390 × 844, sin guardar: la acción de creación se alineó junto al título en escritorio y flotó en móvil; en las posiciones observadas no cubrió Guardar ni hubo desbordamiento horizontal. Al volver al perfil apareció temporalmente un error de conexión en Provincia. No se completó el recorrido de guardado ni la matriz cruzada.

**Compilación:** `npm run build` falló porque Turbopack no resolvió el enlace local de `@ikxvxn/databi-sharedtypes`. `npx next build` terminó con Webpack y advertencias de lint en archivos ajenos al feature. Esto no sustituye la instalación limpia del paquete publicado.

### Injerencia pendiente: configuración avanzada y edición de fuentes

- [ ] Verificar que la moneda base es empresarial y, después de crear una fuente, la moneda local aparece en su sección de conexión con guardado independiente. Simular sincronización en curso, completar la declaración luego y comprobar que la creación no se representa como atómica. Confirmar que declaraciones preexistentes sobreviven sin borrado ni conversión.
- [ ] Verificar que editar moneda local requiere `data_source:update` sobre el tenant real resuelto por el Servidor, no `company_settings:update`; probar permiso ausente, fuente ajena y tenant ajeno.
- [ ] Probar diferencia entre moneda local y base, aviso, confirmación explícita, cancelación, revisión optimista y rechazo de edición obsoleta con solicitud de recarga; un cambio de base o identidad no puede aceptar una confirmación obsoleta.
- [ ] Verificar que el servidor usa CRC por defecto cuando no existe moneda verificable ni declaración, sin presentar ese valor como detectado y sin sobrescribir declaraciones previas. Un fallo de guardado posterior no debe ocultar ni revertir la fuente.
- [ ] Confirmar que Parámetros obligatorios se agrupa visualmente dentro de Configuración avanzada y mantiene el permiso y guardado propios, incluido el acceso de quien solo puede administrar parámetros.
- [ ] Verificar el origen como select, el énfasis de **Multimoneda**, tooltips de moneda base y vínculos dirigidos, estados accesibles y cambio de empresa sin mostrar datos ni respuestas anteriores.
- [ ] Comprobar cabecera y acción de creación en escritorio y móvil, que la acción flotante no impida guardar, agrupación monetaria y navegación de pestañas con teclado.
- [ ] Ejecutar esta matriz, los criterios vigentes del paquete y la [validación cruzada](../../../../Servidor/docs/2026-12-17-Configuracion-avanzada-empresa/validacion.md).

- **Confirmado en navegador (28 de noviembre de 2026, Costa Rica; dominio oficial):** aparecen ingreso por contraseña, opción Google y registro; se abrió el registro y la recuperación y se volvió al ingreso. `/login/select-business`, `/visor-datos` y `/reportes` redirigieron a `/login` sin sesión. No se enviaron formularios ni correos.
- **Pruebas locales:** los casos de localización, usuarios y permisos de `tests/authLocale.test.cjs` y `tests/createCompanyUser.test.cjs` pasaron.
- **Confirmado en navegador local (`localhost:3000`, sesión compartida):** el selector cambió entre dos empresas autorizadas. Al pasar de una empresa con datos a otra sin fuentes visibles en el visor, se restableció el selector de fuente y la tabla anterior desapareció.
- **No ejecutado:** ingreso completo controlado, restauración de la empresa al recargar y cambio durante una petición aún en curso.
- **Política de contraseñas:** `node --test tests/*.test.cjs` pasó (97/97) en Windows, Node.js 22, con SharedTypes local recompilado. [Localización de reglas](../../tests/authLocale.test.cjs) y [formulario de Cuenta](../../tests/createCompanyUser.test.cjs) cubren los mensajes y el rechazo de contraseñas débiles; no se modificaron credenciales reales.
