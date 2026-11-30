# Requerimientos: Visor de datos y parámetros

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Alcance, decisiones y contexto

El visor usa la fuente y tabla elegidas en el contexto de la empresa activa. La configuración de parámetros virtuales se refleja a través del servidor. Caché local y permisos son responsabilidades distintas.

El visor no se monta hasta confirmar `data_viewer:read` para la empresa activa. El permiso de lectura de reportes no da acceso al visor.
Al recargar, se muestra un indicador de carga mientras se restaura la sesión y se verifican los permisos de la empresa guardada, si sigue asignada al usuario.

Para `Customer` e `Items`, consulta el [inventario técnico del Servidor](../../../../Servidor/docs/2026-11-28-Clientes-y-articulos/requerimientos.md#inventario-vigente) y el [contrato de campos y alias de SharedTypes](../../../../DATABI-SharedTypes/docs/2026-11-28-Contratos-de-QuickBooks/requerimientos.md). El visor no define otro catálogo de campos físicos.

- La [caché del visor](../../src/store/tableViewerSlice.ts) separa datos y esquema. Las claves de datos abarcan fuente, tabla y consulta; la invalidación conserva esa granularidad y descarta respuestas obsoletas sin volver a poblar la caché. Los límites de tamaño y caducidad se controlan por separado.
- Para fórmulas, el [editor](../../src/lib/virtualParamEditorRules.ts), el [contrato compartido](../../../../DATABI-SharedTypes/src/logicalRule.ts) y el [compilador](../../../../Servidor/utils/logicalRuleCompiler.ts) deben coincidir en sintaxis, operandos, tipos de resultado y agregaciones. Se preservan las restricciones de campos y las reglas de dependencias; las expresiones no se ejecutan como JavaScript.

Trazabilidad: ERS §3.5–3.6.
