/**
 * Escapa los metacaracteres de una expresión regular. Todo texto que el usuario escribe y que se
 * usa dentro de `$regex` (buscadores) debe pasar por aquí: sin escapar, `.*`, `(a+)+$` o `[` se
 * interpretan como patrón (búsquedas que devuelven todo, errores 500 o ReDoS).
 */
export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}