// Capa 1 contra la inyección NoSQL: elimina de la entrada las claves que MongoDB interpretaría como
// operadores o que permiten alterar el prototipo del objeto.
//
//  - `$...`  : operadores ($ne, $gt, $where, $set...). Es la vía de la inyección clásica:
//              {"email": {"$ne": null}} convierte un filtro de igualdad en "cualquier valor".
//  - `[$`    : lo mismo cuando llega en la forma `campo[$ne]` de una query string.
//  - __proto__ / constructor / prototype : contaminación de prototipos.
//  - NUL     : trunca nombres de campo en algunos controladores.
//
// Las claves con punto (`a.b`) NO se eliminan aquí: la aplicación usa rutas con punto de forma
// legítima (parámetros anidados como `BillAddress.City` en filtros de reportes). Cada esquema de la
// capa 2 decide dónde se permiten y valida su forma.

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_DEPTH = 32;

export class PayloadTooDeepError extends Error {
  readonly status = 400;
  constructor() {
    super('payload demasiado anidado');
    this.name = 'PayloadTooDeepError';
  }
}

export function isForbiddenKey(key: string): boolean {
  return key.startsWith('$') || key.includes('[$') || key.includes('\0') || FORBIDDEN_KEYS.has(key);
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Limpia `value` en el sitio y devuelve cuántas claves eliminó. Solo recorre objetos planos y
 * arrays: Buffers, fechas y demás instancias (p. ej. el cuerpo binario de un Excel) se dejan intactos.
 * Es iterativo: una entrada con miles de niveles no agota la pila.
 */
export function sanitizeMongoKeys(value: unknown): number {
  let removed = 0;
  const stack: Array<{ node: unknown; depth: number }> = [{ node: value, depth: 0 }];

  while (stack.length > 0) {
    const { node, depth } = stack.pop()!;
    if (depth > MAX_DEPTH) throw new PayloadTooDeepError();

    if (Array.isArray(node)) {
      for (const item of node) stack.push({ node: item, depth: depth + 1 });
    } else if (isPlainObject(node)) {
      for (const key of Object.keys(node)) {
        if (isForbiddenKey(key)) {
          delete node[key];
          removed += 1;
        } else {
          stack.push({ node: node[key], depth: depth + 1 });
        }
      }
    }
  }
  return removed;
}