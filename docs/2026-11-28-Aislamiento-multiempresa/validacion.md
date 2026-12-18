# Validación: Aislamiento de datos por empresa

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Evidencia y criterios de aceptación

La evidencia histórica de esta página no se reejecutó para los criterios nuevos de edición de moneda por fuente; no valida ni cierra esta injerencia.

### Injerencia pendiente: configuración avanzada

- **Roles personalizados, Windows:** `node --import tsx --test --test-name-pattern='company admins manage delegated roles' tests\authorization.test.ts` falló inicialmente por utilizar una sesión con un `MongoClient` distinto y pasó tras usar el cliente central para ambas bases. La prueba cubre creación, edición, asignación, aislamiento entre empresas y rechazo de eliminación de roles asignados; utiliza una réplica MongoDB local. El acceso de la cuenta central al tenant y la topología real no se probaron en producción.
- [ ] Verificar aislamiento de la configuración compartida entre conexiones del mismo tenant, acceso denegado entre tenants y permisos reales vigentes por operación. Ejecutar criterios existentes y [validación cruzada](../2026-12-17-Configuracion-avanzada-empresa/validacion.md); no ejecutado para esta propuesta.
- [ ] Verificar que la moneda local se edita solo con `data_source:update` efectivo sobre el tenant real resuelto desde la fuente, sin `company_settings:update`; probar IDs de tenant manipulados, fuente de otra empresa, permisos revocados y revisión obsoleta. No ejecutado para la decisión aprobada; requiere validación cruzada con [Observabilidad de sincronización](../2026-11-28-Observabilidad-de-sincronizacion/validacion.md).

- **Pruebas locales:** `npm test` pasó (203/203), incluidos `tests/authorization.test.ts` y `tests/session.test.ts`: denegación por defecto, revisiones de permisos, asignaciones separadas y resolución de fuentes de la misma empresa.
- **Confirmado en navegador:** sin sesión, selector, visor y reportes redirigieron a `/login` en el dominio oficial. En local, con una cuenta autorizada en dos empresas, el visor dejó de mostrar las filas de la primera al pasar a la segunda, y el reporte de clientes indicó que la segunda no tenía fuentes compatibles.
- **No ejecutado en navegador:** cambiar durante una petición en curso ni repetir consultas y descargas con un perfil autorizado en una sola empresa. El caso anterior verifica el cambio visible de contexto, no la denegación de acceso a recursos ajenos. No migrar ni borrar datos para esta validación.
- **Regresión de RBAC:** [authorization.test.ts](../../tests/authorization.test.ts) cubre denegación por defecto, revisiones inmediatas, resolución del propietario, segregación entre empresas y fallo cerrado sin política. Pasó en la ejecución enfocada del merge (60/60 en total), con Node.js 22 y SharedTypes local compilado.
