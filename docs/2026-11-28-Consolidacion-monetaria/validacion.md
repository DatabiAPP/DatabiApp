# Validación: Consolidación en moneda base

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Evidencia y criterios de aceptación

- **Pruebas locales:** `npm test` pasó (203/203), incluidos montos en moneda base, comparación y formatos de exportación. La suite separada `npm run test:indicators` tuvo un fallo por la forma esperada de una fila Composite (`customerId` y `consolidatedCustomer`).
- **No ejecutado en navegador:** conciliar importes de prueba en moneda local y extranjera, incluyendo signo y tasa faltante, entre pantalla y exportación.
- [x] **Revisión documental:** la responsabilidad de conversión queda separada de tipos de reportes y presentación/exportación; los enlaces locales se comprobaron.
