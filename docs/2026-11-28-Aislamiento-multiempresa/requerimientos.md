# Requerimientos: Aislamiento de datos por empresa

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Alcance, decisiones y contexto

Una sesión no otorga acceso a todas las empresas: la asignación y los permisos se verifican por empresa. Los datos del tenant se resuelven por su base de datos, no por una base fija en el cliente. La limpieza o migración de datos históricos no se considera validada por el diseño actual. Véase [empresa activa](../../../Cliente/databi-app/docs/2026-11-28-Acceso-y-empresas/requerimientos.md).

Trazabilidad: ERS §3.2–3.3 y §3.10.

### Autorización y fachada RBAC

- `Company` es el tenant. Los [modelos de autorización](../../models/authorizationModels.ts) mantienen una asignación por par usuario/empresa y revisiones de la matriz. Sin asignación, concesión o política disponible se deniega el acceso. Los privilegios de plataforma son independientes de los roles de empresa.
- La [fachada](../../services/companyAuthorizationFacade.ts) verifica los recursos de la empresa objetivo antes de dar acceso. El permiso se asigna a una operación, no al verbo HTTP: el catálogo de reportes requiere `report:read`, la ejecución y los años comparables `report:run`, y la exportación `report:export`. Plantillas y archivos usan permisos propios.
- Una revisión de concesiones para acciones existentes se aplica en ejecución. Incorporar una acción nueva requiere declararla en el [contrato compartido](../../../DATABI-SharedTypes/src/authorization.ts), vincularla a la ruta y comprobarla con pruebas. La matriz activa no se duplica como una tabla fija en la documentación ni en el Cliente.
- El Cliente consulta permisos efectivos para su empresa activa. La interfaz no reemplaza la decisión del Servidor. Esta versión no implementa permisos por creador, por proyecto o por cada fuente como política independiente.
- En compilaciones sin el recurso `log`, las concesiones almacenadas de ese recurso se conservan en la política compartida, pero no se devuelven ni aplican como permisos efectivos y no bloquean otros recursos. Las demás concesiones no reconocidas siguen provocando un fallo cerrado.
- El Admin de empresa crea, edita y elimina roles personalizados dentro de su empresa, sin alterar la matriz global. Los permisos se limitan a los delegables vigentes de Admin; editar un rol cambia los permisos efectivos de sus usuarios. El servidor rechaza la eliminación si existe al menos una asignación al rol. No se delega la administración de membresías o de la empresa por medio de estos roles.
- La transacción de roles personalizados consulta la política del tenant y modifica los registros centrales mediante el mismo cliente MongoDB. El despliegue requiere que la base central y las de empresas estén en el mismo clúster, con transacciones entre bases y acceso de lectura y escritura de la cuenta central a las bases de empresas; esta topología fue confirmada por el usuario.
- Los reportes no aplican restricciones por representante de ventas. El acceso sigue limitado por los permisos del rol y por la empresa de la fuente.

### Injerencia aprobada: moneda local por fuente

La [configuración avanzada](../2026-12-17-Configuracion-avanzada-empresa/requerimientos.md) deja la moneda base en el ámbito empresarial y sitúa la moneda local en cada conexión. Editar ese dato exige `data_source:update` sobre la fuente; no exige `company_settings:update`. El Servidor resuelve fuente, empresa propietaria y tenant desde los registros persistidos, verifica el permiso efectivo de esa empresa y rechaza fuente o tenant ajeno, aunque el Cliente envíe un ID diferente. Aplicar revisión optimista y denegar ediciones obsoletas sin sobrescribir declaraciones de otras fuentes.

### Contrato del perfil de empresa

- La lectura y la edición del perfil proyectan [`CompanyProfileResponse`](../../../DATABI-SharedTypes/src/companyContracts.ts), con `id` en la empresa y `_id` textual en los negocios. El [servicio](../../services/companyService.ts) conserva la forma de creación y listado por separado. La consulta de negocios devuelve un arreglo; su creación devuelve el perfil actualizado. El [servicio del Cliente](../../../Cliente/databi-app/src/api/companyService.ts) consume estas formas compartidas.
- El [schema de empresa](../../schemas/company.ts) reutiliza el [patrón de identificación costarricense](../../../DATABI-SharedTypes/src/costaRicanIdNumber.ts) de ocho dígitos. El Cliente usa el mismo patrón; cada capa conserva su tratamiento de espacios y sus mensajes. El teléfono tiene su propia validación.
