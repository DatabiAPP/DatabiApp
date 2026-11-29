# Validación: Despliegue y protección del cliente

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Evidencia y criterios de aceptación

- **Confirmado en navegador:** el dominio oficial abre el formulario público, y visor y reportes redirigen al acceso sin sesión.
- **No verificado:** configuración de Preview, cabeceras efectivas y flujo autenticado a través del proxy. En Preview autorizado, comprobar acceso con y sin sesión y verificar que no apunta a escritura de producción.
