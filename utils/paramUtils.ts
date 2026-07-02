import { type Request } from 'express';

export type ParamMap<T extends string = string> = Record<T, string | undefined>;

export function extractParams<T extends string = string>(req: Request, keys: T[]): ParamMap<T> {
  const source = { ...(req.query ?? {}), ...(req.body ?? {}) } as Record<string, unknown>;
  const out = {} as ParamMap<T>;

  for (const k of keys) {
    const v = source[k];
    if (typeof v === 'string') out[k] = v;
    else if (Array.isArray(v) && v.length) out[k] = String(v[0]);
    else if (v != null) out[k] = String(v);
    else out[k] = undefined;
  }

  return out;
}

/**
 * Extrae un string único de un parámetro que puede ser string | string[]
 * Express puede devolver array en algunos casos, este helper asegura un string.
 */
export function getParamAsString(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] || '';
  return value || '';
}


