# Validación: Visor de datos y parámetros

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Evidencia y criterios de aceptación

- **Pruebas locales:** `tests/dataTable.test.cjs` pasó; `tests/tableViewerCache.test.ts` no se ejecutó.
- **Confirmado en navegador local:** en Inicio → Listados generales, se eligió una fuente y se cargó `Cuenta`; pasar de página 1 a 2 cambió la primera fila. Al cambiar de empresa se limpió la tabla. El selector emitió advertencias de React al seleccionar y restablecer valores, sin impedir el recorrido.
- **No ejecutado:** cambiar de fuente mientras una consulta sigue en curso ni editar parámetros. En una fuente de prueba, confirmar que se actualiza la tabla después de editar un parámetro.
- **Al cambiar esta capacidad:** contrastar claves, invalidación y respuestas tardías con las [pruebas de caché](../../tests/tableViewerCache.test.ts); verificar cambios de tabla, página y filtro. Si cambia una fórmula, comprobar aceptación y rechazo del operador en editor y [pruebas del compilador](../../../../Servidor/tests/logicalRuleCompiler.test.ts).
