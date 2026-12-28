import {
  CONSOLIDATED_CUSTOMER_PARAM,
  TypeOfOriginEnum,
  getTableAliasesForOrigin,
  type ITableAliasEntry,
} from '@ikxvxn/databi-sharedtypes';
import { resolveOriginKey } from '@/config/visibleSchema';
import { currentLang, getLocaleTexts } from '@/i18n';
import { findByNormalizedKey } from '@/lib/utils';

export type SourceAliasTarget = string | number | undefined | null;

export function getParameterPresentation(
  sourceKey: SourceAliasTarget,
  tableName: string,
  parameterName: string
) {
  const name = getParamAliasForSource(sourceKey, tableName, parameterName, parameterName);

  return {
    name,
    localizedName: name,
    table: getTableAliasForSource(sourceKey, tableName, tableName),
  };
}

function findAliasEntry<T extends Record<string, string>>(
  map: T | undefined,
  key: string,
  fallback: string = key
): string {
  if (!map) return fallback;

  const exact = map[key];
  if (exact) return exact;

  return findByNormalizedKey(Object.entries(map), key) ?? fallback;
}

function resolveTableEntry(
  sourceKey: SourceAliasTarget,
  tableName: string
): ITableAliasEntry | undefined {
  const origin = resolveOriginKey(sourceKey ?? undefined);
  const candidateOrigins =
    origin !== undefined
      ? [origin]
      : sourceKey === undefined || sourceKey === null || sourceKey === ''
        ? (Object.values(TypeOfOriginEnum).filter(
            (value): value is number => typeof value === 'number'
          ))
        : [];

  for (const candidateOrigin of candidateOrigins) {
    const tables = getTableAliasesForOrigin(candidateOrigin, currentLang);
    if (!tables) continue;

    const exactMatch = tables[tableName];
    if (exactMatch) return exactMatch;

    const normalizedMatch =
      findByNormalizedKey(Object.entries(tables), tableName) ??
      findByNormalizedKey(
        Object.values(tables).map((entry) => [entry.alias, entry] as [string, ITableAliasEntry]),
        tableName
      );
    if (normalizedMatch) return normalizedMatch;
  }

  return undefined;
}

export function getTableAliasForSource(
  sourceKey: SourceAliasTarget,
  tableName: string,
  fallback: string = tableName
): string {
  return resolveTableEntry(sourceKey, tableName)?.alias ?? fallback;
}

export function getFieldAliasForSource(
  sourceKey: SourceAliasTarget,
  tableName: string,
  fieldName: string,
  fallback: string = fieldName
): string {
  const entry = resolveTableEntry(sourceKey, tableName);
  return findAliasEntry(
    entry?.fields,
    fieldName,
    findAliasEntry(entry?.paramAliases, fieldName, fallback)
  );
}

export function getValueAliasesForSource(sourceKey: SourceAliasTarget, tableName: string) {
  return resolveTableEntry(sourceKey, tableName)?.valueAliases;
}

export function getParamAliasForSource(
  sourceKey: SourceAliasTarget,
  tableName: string,
  paramName: string,
  fallback: string = paramName
): string {
  if (paramName.trim().toLowerCase() === CONSOLIDATED_CUSTOMER_PARAM.toLowerCase()) {
    return getLocaleTexts().pages.dataViewer.editParams.consolidatedCustomerLabel;
  }
  return findAliasEntry(resolveTableEntry(sourceKey, tableName)?.paramAliases, paramName, fallback);
}
