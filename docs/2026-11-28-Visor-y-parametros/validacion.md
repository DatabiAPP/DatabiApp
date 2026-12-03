# Validación: Visor de datos y parámetros

[Plan](plan.md) · [Requerimientos](requerimientos.md) · [Validación](validacion.md) · [Constitución](../../constitución.md)

## Criterios y evidencia

- [x] Navegación básica del visor: en navegador local se cargó Cuenta, cambiar de página actualizó las filas y cambiar de empresa limpió la tabla. El selector mostró advertencias de React sin impedir el recorrido. Evidencia registrada el 2026-12-01.
- [x] Caché y paginación de Registros de actividad: las pruebas focalizadas cubren estabilidad durante carga, reutilización de página y exclusión de nombres al cambiar permisos.
- [x] Revisión estática de columnas: DataTable conserva medidas por clave de tabla, distribuye el ancho por tipo, reserva 96 px para Acciones y mantiene la columna como última acción; la medición del ancho disponible ocurre antes del repintado y las columnas ya no animan sus cambios de ancho.
- [x] Ajuste inicial independiente en modal: en Windows, `node --test --test-name-pattern='nested viewer|column sizing updates' tests/dataTable.test.cjs` pasó dos casos; el visor anidado inicia sin ajuste y sus cambios no afectan al contexto de la página.
- [x] Detalle masivo y medición: en Windows, `node --test --test-reporter=spec tests/logsPage.test.cjs tests/dataTable.test.cjs tests/dataSourceActivityLog.test.cjs tests/activityGrantLocalization.test.cjs` pasó 60 casos en jsdom. Incluye paginación, ancho inicial y límite de 32 filas de muestreo. ESLint de `DataTable.tsx` pasó.
- [x] En Windows, `node --test --test-reporter=spec tests/dataTable.test.cjs tests/logsPage.test.cjs` cubre el reparto sin desbordamiento, el caso estrecho, el separador fijo y la medición tras la carga inicial.
- [x] En Chromium, usando el componente real aislado y los estilos locales, los anchos de 1400 y 2300 px no generaron desplazamiento horizontal; a 700 px sí fue necesario y el separador permaneció alineado al desplazar. Se comprobó que la línea ocupa toda la altura del área de tabla, también con una sola fila. La vista completa autenticada no se inspeccionó.
- [ ] Verificar en navegador autenticado filtros, acciones, anchos estrecho/intermedio/amplio, foco y scroll vertical/horizontal. La inspección autenticada sigue pendiente.
- [ ] Verificar que cambiar de fuente mientras una consulta está en curso descarte la respuesta anterior y que editar un parámetro actualice la tabla.
- [ ] Si se modifica el editor de fórmulas, comprobar aceptación y rechazo de expresiones en el editor y en las [pruebas del compilador](../../../../Servidor/tests/logicalRuleCompiler.test.ts).
- [ ] Inspeccionar en navegador una carga de datos y confirmar que las filas aparecen con los anchos iniciales ya calculados y no cambian de posición al terminar la medición.

**Ajuste de carga y anchos 2026-12-02:** la revisión estática confirma que la medición del ancho disponible usa el efecto de layout y que se quitó la transición de ancho de las columnas. ESLint enfocado de `DataTable.tsx` pasó. No se ejecutaron pruebas automatizadas ni una inspección visual de este ajuste; el criterio de carga estable sigue pendiente.
