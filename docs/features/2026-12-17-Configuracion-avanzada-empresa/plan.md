# Plan: Configuración avanzada por empresa

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

**Plan** | [Requerimientos](requerimientos.md) | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Backend (BE) — Plan: Configuración avanzada por empresa

### Implementación pendiente

**Implementación en curso; ningún paso se considera completo hasta verificar sus criterios y la validación cruzada.**

1. [ ] Implementar la configuración por empresa y la moneda base, manteniendo las reglas y cálculos de los [propietarios](validacion.md#validación-cruzada-obligatoria); no eliminar sus criterios vigentes.
2. [ ] Definir compatibilidad para conservar las declaraciones de moneda local existentes y su asociación a cada fuente; comprobar clientes, contratos y persistencia sin descartar datos ni introducir conversiones.
3. [ ] Resolver la moneda local en el servidor, dando prioridad a la metadata verificable y la declaración guardada; usar CRC como default cuando ambas falten, sin describirlo como detección. La edición manual independiente requiere `data_source:update` sobre el tenant de la fuente persistida.
4. [ ] Aplicar revisión optimista a la fuente y rechazar estados obsoletos; comparar la moneda local con la moneda base actual y pedir confirmación explícita de cualquier diferencia vigente.
5. [ ] Integrar Desktop y mantener Online deshabilitado; preservar importación e histórico de los seis tipos, aplicar visibilidad del lado servidor y filtros por join donde correspondan.
6. [ ] Integrar moneda, vínculos dirigidos sin conversión, exclusiones y agrupación por cliente; alinear con la regla aprobada de Etapa 1 en [Consolidación monetaria](../2026-11-28-Consolidacion-monetaria/plan.md) (`sourceHomeCurrency === baseCurrency` y `!currencyWasLinked`, independientemente de `consolidatedCustomer`), manteniendo fuera de alcance la conversión cruzada entre monedas base distintas (`sourceHomeCurrency !== baseCurrency`).
7. [ ] Integrar Parámetros obligatorios dentro de la **misma `Card`** de Configuración avanzada (`General y conexiones`, `Monedas`, `Tipos de artículos habilitados`, `Parámetros obligatorios`) y consolidar el guardado en un **único botón `Guardar`** (retirando los botones individuales `Guardar configuración` por tabla), preservando permisos independientes (`company_settings:update` vs `company_required_parameters:manage`), despacho selectivo solo de secciones/tablas dirty y manejo explícito de fallos parciales.
8. [ ] Añadir UI localizada, concisa y accesible: origen como select, **Multimoneda** (`<Switch>` shadcn), tooltip `(i)` a la derecha de «Configuración avanzada» para «Estas opciones se aplican a todas las conexiones de la empresa.», tooltips acordados para moneda base y vínculos dirigidos, eliminación de los subtítulos redundantes de tipos de artículos y parámetros obligatorios, skeletons estrictamente sobre datos dinámicos (nunca sobre títulos/etiquetas), errores y confirmaciones; invalidar datos y respuestas al cambiar de empresa. No sustituir autorización del Servidor.
9. [ ] Añadir auditoría de cambios efectivos sin lecturas ni secretos conforme a [Loggers](../2026-11-28-Loggers/requerimientos.md); aplicar permisos efectivos en cada operación.
10. [ ] Ejecutar pruebas focalizadas y regresiones existentes, y la validación cruzada de **todos** los propietarios enumerados en [validación](validacion.md). Si falla un criterio anterior, detenerse y preservar el contrato o acordar formalmente su modificación.

Cada paso en jurisdicción ajena exige el cambio mínimo y evidencia independiente. No se modifican los archivos sucios de Visor y parámetros; su evaluación queda pendiente.
