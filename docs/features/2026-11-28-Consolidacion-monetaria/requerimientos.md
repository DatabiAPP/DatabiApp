# Requerimientos: Consolidación monetaria

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | **Requerimientos** | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Backend (BE) — Requerimientos: Consolidación en moneda base

### Alcance, decisiones y contexto

La moneda base usa la información de valoración del origen y no trata una conversión faltante como un total completo. El diagnóstico de datos ausentes se distingue del formato con que la interfaz muestra cifras. Véase el [contrato monetario](../../../packages/sharedtypes/src/reports.ts).

La [decisión de Configuración avanzada](../2026-12-17-Configuracion-avanzada-empresa/requerimientos.md) establece la moneda base una vez por empresa y la moneda local por conexión, editable en el formulario de su fuente. Cambiar esas declaraciones conserva los datos y cálculos ya existentes: no autoriza una conversión nueva, una tasa implícita, ni presentar como USD/EUR un resultado CRC. Si la valoración solicitada no es verificable, se mantiene el contrato de resultado incompleto/no disponible del reporte propietario.

#### Frontera de responsabilidad

- Esta capacidad decide cuándo una medida puede valorarse, agregarse y representarse como parcial o no recuperable.
- Las reglas de cuáles documentos intervienen y cómo se agrupan pertenecen a [tipos de reportes](../2026-11-29-Tipos-de-reportes/requerimientos.md).
- La presentación decimal, la escala y las leyendas pertenecen a [plantillas y archivos](../2026-11-28-Plantillas-y-archivos/requerimientos.md) y al visor del cliente.
- Los metadatos `_homeCurrency` son el contrato transportado por SharedTypes; no se deben reconstruir ni reinterpretar en otro formulario compartido.

Esta decisión afecta la configuración y procedencia, no cambia por sí sola el importe de registros ya importados ni el cálculo de valoración vigente. Una discrepancia confirmada entre moneda local y base significa que ambas son distintas; no constituye una instrucción de convertirlas.

Trazabilidad: ERS §3.7.
