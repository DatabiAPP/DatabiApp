import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { defaultTablesByExternalDb, VirtualPopulationMethodEnum } from '@ikxvxn/databi-sharedtypes';
import type { VirtualParam, TypeOfOriginEnum } from '@ikxvxn/databi-sharedtypes';
import { getFieldAliasForSource, getParamAliasForSource } from '@/i18n/sourceAliases';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function toSentenceCase(value: string): string {
  const acronyms: string[] = [];
  const normalized = value
    .replace(/(?<![\p{L}\p{N}])[\p{Lu}\d]{2,}(?![\p{L}\p{N}])/gu, (acronym) => {
      const index = acronyms.push(acronym) - 1;
      return `__ACRONYM_${index}__`;
    })
    .toLocaleLowerCase('es');
  const restored = normalized.replace(
    /__acronym_(\d+)__/g,
    (_match, index: string) => acronyms[Number(index)] ?? ''
  );
  const characters = Array.from(restored);
  const hasSummationPrefix = ['Σ', 'σ'].includes(characters[0] ?? '') && characters[1] === '(';
  const firstLetter = hasSummationPrefix
    ? 2
    : characters.findIndex((character) => /\p{L}/u.test(character));
  if (hasSummationPrefix) characters[0] = 'Σ';
  if (firstLetter >= 0) characters[firstLetter] = characters[firstLetter].toLocaleUpperCase('es');
  return characters.join('');
}

export function hasLogicalOperation(expression: string | undefined): boolean {
  return Boolean(expression && /[+*/-]/.test(expression));
}

export function localizeLogicalExpression(
  expression: string,
  sourceKey: string | number | undefined,
  tableName: string
): string {
  if (!tableName) return expression;
  return expression.replace(/\b[A-Za-z_][A-Za-z0-9_]*\b/g, (token) => {
    const fieldAlias = getFieldAliasForSource(sourceKey, tableName, token, token);
    if (fieldAlias !== token) return fieldAlias;
    return getParamAliasForSource(sourceKey, tableName, token, token);
  });
}

export function getLogicalExpressionsByName(
  origin: TypeOfOriginEnum | undefined,
  tableName: string,
  virtualParams: VirtualParam[]
): Map<string, string> {
  const expressions = new Map<string, string>();
  if (origin === undefined) return expressions;

  const tableDefaults = defaultTablesByExternalDb[origin]?.find(
    (table) => table.table === tableName
  );
  for (const param of tableDefaults?.defaultParams ?? []) {
    if (
      param.populationMethod ===
        VirtualPopulationMethodEnum[VirtualPopulationMethodEnum.logical_rule] &&
      param.name &&
      param.expression
    ) {
      expressions.set(param.name, param.expression);
    }
  }
  for (const param of virtualParams) {
    if (
      param.populationMethod ===
        VirtualPopulationMethodEnum[VirtualPopulationMethodEnum.logical_rule] &&
      param.expression
    ) {
      expressions.set(param.name, param.expression);
    }
  }
  return expressions;
}

/**
 * Convierte un valor (string o número) a su correspondiente valor de enum numérico.
 * @param enumObj - El objeto enum (ej: DataSourceStatusEnum)
 * @param value - El valor a convertir (puede ser string o número)
 * @param fallback - Valor por defecto si no se encuentra
 * @returns El valor numérico del enum
 */
export function toEnumValue<T extends Record<string, string | number>>(
  enumObj: T,
  value: string | number | undefined | null,
  fallback: number
): number {
  if (value === undefined || value === null) return fallback;

  if (typeof value === 'number') {
    // Verificar que el número existe en el enum
    const key = enumObj[value as keyof T];
    return key !== undefined ? value : fallback;
  }

  if (typeof value === 'string') {
    const enumValue = enumObj[value as keyof T];
    return typeof enumValue === 'number' ? enumValue : fallback;
  }

  return fallback;
}

/**
 * Convierte un valor numérico de enum a su clave string.
 * @param enumObj - El objeto enum (ej: TypeOfOriginEnum)
 * @param value - El valor numérico a convertir
 * @returns La clave string del enum o undefined si no existe
 */
export function toEnumKey<T extends Record<string, string | number>>(
  enumObj: T,
  value: number | undefined | null
): Extract<keyof T, string> | undefined {
  if (value === undefined || value === null) return undefined;

  for (const key of Object.keys(enumObj)) {
    if (Number.isNaN(Number(key)) && enumObj[key] === value) {
      return key as Extract<keyof T, string>;
    }
  }
  return undefined;
}

/** Normaliza una clave para comparación tolerante a mayúsculas/guiones/espacios. */
export function normalizeLookupKey(value: string): string {
  return value
    .trim()
    .replace(/[_\s-]+/g, '')
    .toLowerCase();
}

/** Busca un valor por clave normalizada cuando el match exacto falla (typos de formato, no de contenido). */
export function findByNormalizedKey<T>(entries: Iterable<[string, T]>, key: string): T | undefined {
  const normalized = normalizeLookupKey(key);
  for (const [entryKey, value] of entries) {
    if (normalizeLookupKey(entryKey) === normalized) return value;
  }
  return undefined;
}

export function createEnumMap(
  enumObj: Record<string, string | number>,
  labels: Record<string, string>
): Map<number, string> {
  const result = new Map<number, string>();

  Object.keys(enumObj).forEach((key) => {
    if (!Number.isNaN(Number(key))) return;

    const enumValue = enumObj[key];
    if (typeof enumValue !== 'number') return;

    const label = labels[key];
    if (label !== undefined) {
      result.set(enumValue, label);
    }
  });

  return result;
}

/**
 * Construye un query string a partir de un objeto de parámetros.
 * Ignora valores undefined, null y strings vacíos.
 */
export function buildQueryString(params: Record<string, unknown>): string {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.set(key, String(value));
    }
  });
  return searchParams.toString();
}

/**
 * Extrae el id de una entidad recibida del backend, tolerando que la
 * respuesta serializada use `_id` (documento Mongoose crudo) o `id`
 * (forma transformada). Evita el bug de guardar la cadena literal
 * "undefined" cuando el campo esperado no existe en la respuesta real.
 */
export function getEntityId(entity: { _id?: unknown; id?: unknown } | null | undefined): string {
  if (!entity) return '';
  const raw = entity._id ?? entity.id;
  return raw === undefined || raw === null ? '' : String(raw);
}

const CURRENT_COMPANY_STORAGE_KEY = 'databi.currentCompanyId';

/**
 * Persiste la empresa activa para que las llamadas por tenant sobrevivan a
 * recargas de página, donde el estado de Redux vuelve a su valor inicial y la
 * cookie de sesión no siempre está disponible en `localhost`.
 */
export function saveCurrentCompanyId(companyId: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(CURRENT_COMPANY_STORAGE_KEY, companyId);
}

/** Obtiene la empresa activa persistida (o null si no hay ninguna). */
export function getStoredCurrentCompanyId(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(CURRENT_COMPANY_STORAGE_KEY);
}

/** Elimina la empresa activa persistida al cerrar sesión. */
export function clearStoredCurrentCompanyId(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(CURRENT_COMPANY_STORAGE_KEY);
}
