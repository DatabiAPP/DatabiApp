# Validación: Navegación de features — SharedTypes

[Plan](plan.md) · [Requerimientos](requerimientos.md) · [Constitución](../../constitución.md)

## Evidencia y criterios de aceptación

- **Crítico:** desde la constitución se llega al paquete de navegación; cada paquete fechado tiene los tres Markdown requeridos y los enlaces del mapa apuntan a archivos existentes. No queda un índice de inventario suelto.
- **Prueba automatizada:** ejecuta `node --test tests/featureDocs.test.cjs` desde la raíz de SharedTypes. La [prueba del repositorio](../../tests/featureDocs.test.cjs) comprueba esos criterios sin iniciar la aplicación.
- **Resultado local:** 2/2 casos aprobados en Windows con Node.js 22.20.0.
- **Navegador:** no aplica; el cambio no modifica flujos de la aplicación.
