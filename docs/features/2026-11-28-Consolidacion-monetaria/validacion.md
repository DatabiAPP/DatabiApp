# Validación: Consolidación monetaria

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | [Requerimientos](requerimientos.md) | **Validación** | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Backend (BE) — Validación: Consolidación en moneda base

### Evidencia y criterios de aceptación

La evidencia histórica de esta página no se reejecutó para la decisión de moneda por fuente ni para bases no CRC; los nuevos criterios siguen pendientes.

#### Injerencia pendiente: configuración avanzada

- [ ] Validar moneda base por empresa y moneda local por conexión, preservación de importes/datos históricos, exclusiones sin borrado, vínculos dirigidos sin conversión y agrupación por cliente. Una discrepancia confirmada no debe producir conversión implícita.
- [ ] Para base distinta de CRC y tasas/datos ausentes, verificar que ningún cálculo se etiquete falsamente ni invente una conversión, total o cero; usar estado incompleto/no disponible o error según el reporte propietario. La integración completa con [Configuración avanzada](../2026-12-17-Configuracion-avanzada-empresa/validacion.md) y pruebas de bases no CRC siguen pendientes.
- [ ] Ejecutar esta matriz, los criterios vigentes de los propietarios de reportes y la [validación cruzada](../2026-12-17-Configuracion-avanzada-empresa/validacion.md); no ejecutado para la decisión aprobada.

- **Pruebas locales:** `npm test` pasó (203/203), incluidos montos en moneda base, comparación y formatos de exportación. La suite separada `npm run test:indicators` tuvo un fallo por la forma esperada de una fila Composite (`customerId` y `consolidatedCustomer`).
- **No ejecutado en navegador:** conciliar importes de prueba en moneda local y extranjera, incluyendo signo y tasa faltante, entre pantalla y exportación.
- [x] **Revisión documental:** la responsabilidad de conversión queda separada de tipos de reportes y presentación/exportación; los enlaces locales se comprobaron.
