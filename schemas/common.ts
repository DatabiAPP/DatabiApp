import { z } from 'zod';
import { isForbiddenKey, isPlainObject } from '../utils/mongoSanitize.js';

// Mensajes de Zod en español.
z.config(z.locales.es());

// ── Identificadores y nombres ────────────────────────────────────────────────────────────────

/** ObjectId de MongoDB: siempre un string de 24 hexadecimales, nunca un objeto. */
export const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, 'identificador inválido');

const CONTROL_CHARS = /[\u0000-\u001F\u007F]/;
const hasNoControlChars = (value: string) => !CONTROL_CHARS.test(value);

/** Texto libre de una línea (nombres, alias): recortado, sin caracteres de control. */
export const textSchema = (max = 200) =>
  z.string().trim().min(1).max(max).refine(hasNoControlChars, 'contiene caracteres no permitidos');

export const optionalTextSchema = (max = 1000) =>
  z.string().trim().max(max).refine(hasNoControlChars, 'contiene caracteres no permitidos');

// Texto de varias líneas (descripciones, mensajes): admite salto de línea y tabulación.
const hasNoControlCharsExceptWhitespace = (value: string) =>
  !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value);
export const multilineTextSchema = (max = 2000) =>
  z.string().trim().max(max).refine(hasNoControlCharsExceptWhitespace, 'contiene caracteres no permitidos');

// Nombre usado como CLAVE de un documento Mongo (campos de parámetros, columnas). Un `$` al inicio
// lo convierte en operador y un `.` en una ruta anidada, así que ninguno de los dos se permite.
export const fieldNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .refine(v => !v.includes('$') && !v.includes('.') && hasNoControlChars(v), 'nombre de campo no permitido');

// Ruta de campo (admite puntos para campos anidados como `BillAddress.City`), sin `$`.
export const fieldPathSchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .refine(
    v =>
      !v.includes('$') &&
      hasNoControlChars(v) &&
      !v.startsWith('.') &&
      !v.endsWith('.') &&
      !v.includes('..'),
    'nombre de campo no permitido'
  );

/** Nombre de tabla de una conexión externa (viene en la URL y en cuerpos). */
export const tableNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .refine(v => !v.includes('$') && hasNoControlChars(v), 'nombre de tabla no permitido');

export const httpUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine(value => {
    try {
      const { protocol } = new URL(value);
      return protocol === 'https:' || protocol === 'http:';
    } catch {
      return false;
    }
  }, 'debe ser una URL http(s) válida');

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(254)
  .refine(v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'correo electrónico inválido');

// ── Enums del modelo ─────────────────────────────────────────────────────────────────────────

/** Claves de un enum de TypeScript (descarta el mapeo inverso numérico). */
export function enumKeys<T extends Record<string, string | number>>(enumObject: T): [string, ...string[]] {
  const keys = Object.keys(enumObject).filter(key => Number.isNaN(Number(key)));
  return keys as [string, ...string[]];
}

export function enumKeySchema<T extends Record<string, string | number>>(enumObject: T) {
  return z.enum(enumKeys(enumObject));
}

/**
 * Valor de un enum numérico de TypeScript. Acepta el número o su nombre (la API devuelve el nombre,
 * p. ej. `"manual"`, y el Client puede reenviarlo) y siempre entrega el número que guarda MongoDB.
 */
export function enumValueSchema<T extends Record<string, string | number>>(enumObject: T) {
  const values = Object.values(enumObject).filter((v): v is number => typeof v === 'number');
  const byName = new Map(
    Object.entries(enumObject).filter(([key, v]) => Number.isNaN(Number(key)) && typeof v === 'number') as Array<[string, number]>
  );
  return z
    .union([z.number().int(), z.string().max(50)])
    .transform(value => (typeof value === 'string' ? byName.get(value) : value))
    .refine((value): value is number => value !== undefined && values.includes(value), 'valor no permitido');
}

// ── JSON seguro ──────────────────────────────────────────────────────────────────────────────

interface JsonLimits {
  maxDepth: number;
  maxNodes: number;
}

function isSafeJson(value: unknown, { maxDepth, maxNodes }: JsonLimits): boolean {
  let nodes = 0;
  const stack: Array<{ node: unknown; depth: number }> = [{ node: value, depth: 0 }];

  while (stack.length > 0) {
    const { node, depth } = stack.pop()!;
    if (++nodes > maxNodes || depth > maxDepth) return false;

    if (node === null || typeof node === 'string' || typeof node === 'boolean') continue;
    if (typeof node === 'number') {
      if (!Number.isFinite(node)) return false;
      continue;
    }
    if (Array.isArray(node)) {
      for (const item of node) stack.push({ node: item, depth: depth + 1 });
      continue;
    }
    if (isPlainObject(node)) {
      for (const key of Object.keys(node)) {
        if (isForbiddenKey(key)) return false;
        stack.push({ node: node[key], depth: depth + 1 });
      }
      continue;
    }
    return false;
  }
  return true;
}

/**
 * Valor JSON arbitrario pero acotado: solo tipos JSON, sin claves de operador, con profundidad y
 * cantidad de nodos limitadas. Para datos cuyo contenido no se puede fijar de antemano (filtros de
 * reportes, valores por defecto) sin dejar la puerta abierta a objetos de consulta.
 */
export const safeJsonSchema = (limits: Partial<JsonLimits> = {}) => {
  const resolved: JsonLimits = { maxDepth: 6, maxNodes: 10_000, ...limits };
  return z.custom<unknown>(value => isSafeJson(value, resolved), 'valor no permitido');
};

export const safeJsonRecordSchema = (limits: Partial<JsonLimits> = {}) => {
  const resolved: JsonLimits = { maxDepth: 6, maxNodes: 10_000, ...limits };
  return z.custom<Record<string, unknown>>(
    value => isPlainObject(value) && isSafeJson(value, resolved),
    'objeto no permitido'
  );
};

/** Arreglo de objetos planos con contenido JSON acotado (filas de exportación). */
export const safeJsonRecordArraySchema = (limits: Partial<JsonLimits> = {}, maxItems = 200_000) => {
  const resolved: JsonLimits = { maxDepth: 5, maxNodes: 5_000_000, ...limits };
  return z.custom<Record<string, unknown>[]>(
    value =>
      Array.isArray(value) &&
      value.length <= maxItems &&
      value.every(isPlainObject) &&
      isSafeJson(value, resolved),
    'filas no permitidas'
  );
};

// ── Query strings ────────────────────────────────────────────────────────────────────────────

/** Entero recibido como texto en la query string (`?page=2`). Un array o un objeto no pasan. */
export const queryIntSchema = (min: number, max: number) =>
  z
    .string()
    .regex(/^\d{1,9}$/, 'debe ser un número entero')
    .transform(Number)
    .refine(v => v >= min && v <= max, `debe estar entre ${min} y ${max}`);

/** Lista separada por comas (`?searchColumns=a,b`) convertida en array validado. */
export const queryListSchema = <O>(item: z.ZodType<O, string>, maxItems = 100) =>
  z
    .string()
    .max(5000)
    .transform(value => value.split(',').map(part => part.trim()).filter(Boolean))
    .pipe(z.array(item).max(maxItems));

/** Quita las claves `undefined` para que una actualización nunca pise campos con "nada". */
export function pickDefined<T extends Record<string, unknown>>(source: T): Partial<T> {
  return Object.fromEntries(Object.entries(source).filter(([, value]) => value !== undefined)) as Partial<T>;
}