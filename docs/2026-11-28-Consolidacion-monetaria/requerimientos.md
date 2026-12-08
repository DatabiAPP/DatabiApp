# Requerimientos: Consolidación en moneda base

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Alcance, decisiones y contexto

La moneda base usa la información de valoración del origen y no trata una conversión faltante como un total completo. El diagnóstico de datos ausentes se distingue del formato con que la interfaz muestra cifras. Véase el [contrato monetario](../../../DATABI-SharedTypes/src/reports.ts).

### Frontera de responsabilidad

- Esta capacidad decide cuándo una medida puede valorarse, agregarse y representarse como parcial o no recuperable.
- Las reglas de cuáles documentos intervienen y cómo se agrupan pertenecen a [tipos de reportes](../2026-11-29-Tipos-de-reportes/requerimientos.md).
- La presentación decimal, la escala y las leyendas pertenecen a [plantillas y archivos](../2026-11-28-Plantillas-y-archivos/requerimientos.md) y al visor del cliente.
- Los metadatos `_homeCurrency` son el contrato transportado por SharedTypes; no se deben reconstruir ni reinterpretar en otro formulario compartido.

Trazabilidad: ERS §3.7.
