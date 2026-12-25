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
