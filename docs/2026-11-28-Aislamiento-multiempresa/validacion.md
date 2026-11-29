# Validación: Aislamiento de datos por empresa

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Evidencia y criterios de aceptación

- **Pruebas locales:** `npm test` pasó (203/203), incluidos `tests/authorization.test.ts` y `tests/session.test.ts`: denegación por defecto, revisiones de permisos, asignaciones separadas y resolución de fuentes de la misma empresa.
- **Confirmado en navegador:** sin sesión, selector, visor y reportes redirigieron a `/login` en el dominio oficial. En local, con una cuenta autorizada en dos empresas, el visor dejó de mostrar las filas de la primera al pasar a la segunda, y el reporte de clientes indicó que la segunda no tenía fuentes compatibles.
- **No ejecutado en navegador:** cambiar durante una petición en curso ni repetir consultas y descargas con un perfil autorizado en una sola empresa. El caso anterior verifica el cambio visible de contexto, no la denegación de acceso a recursos ajenos. No migrar ni borrar datos para esta validación.
- **Regresión de RBAC:** [authorization.test.ts](../../tests/authorization.test.ts) cubre denegación por defecto, revisiones inmediatas, resolución del propietario, segregación entre empresas y fallo cerrado sin política. Pasó en la ejecución enfocada del merge (60/60 en total), con Node.js 22 y SharedTypes local compilado.
