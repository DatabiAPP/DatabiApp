# Requerimientos: Despliegue y protección

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | **Requerimientos** | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Requerimientos: Despliegue y protección del cliente

### Alcance, decisiones y contexto

El rewrite conserva el mismo origen para el navegador. El marcador no reemplaza la comprobación de sesión en Express. La protección de Preview depende del entorno y no se presume activa por encontrar soporte en código. Véase Despliegue del servidor.

Trazabilidad: ERS §5; SAD §7 y §11.

## Backend (BE) — Requerimientos: Despliegue del servidor

### Alcance, decisiones y contexto

El cron sincroniza fuentes: no programa recetas. Un archivo de configuración no confirma que la protección de Preview, secretos o cron estén activos en un despliegue concreto. Véase protección del cliente.

Trazabilidad: ERS §5; SAD §7 y §11.
