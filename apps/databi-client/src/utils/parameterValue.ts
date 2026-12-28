/** Normaliza un valor ingresado por el usuario según el tipo de parámetro virtual. */
export function normalizeTypedParameterValue(raw: unknown, parameterType: string): unknown {
  if (raw === undefined || raw === '') return null;
  const type = parameterType.toLowerCase();
  if (type.includes('numeric')) {
    return typeof raw === 'number' ? raw : Number(raw);
  }
  if (type === 'boolean' || type === 'bool') {
    return typeof raw === 'boolean' ? raw : raw === 'true';
  }
  return raw;
}

/** Determina si un valor se considera vacío/faltante para parámetros obligatorios. */
export function isMissingParameterValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim().length === 0;
  if (Array.isArray(value)) return value.length === 0;
  if (value instanceof Date) return false;
  if (typeof value === 'object') return Object.keys(value).length === 0;
  return false;
}
