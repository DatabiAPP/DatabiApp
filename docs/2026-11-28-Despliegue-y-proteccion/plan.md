# Plan: Despliegue y protección del cliente

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación vigente

1. [Next](../../next.config.ts) aplica las cabeceras estáticas y reenvía `/backend` al servidor.
2. El [middleware](../../src/middleware.ts) aplica CSP por petición y redirige rutas privadas sin marcador.
3. Cuando se configura, el proxy añade la credencial de automatización del backend desde el entorno del servidor de Next.
