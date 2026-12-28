import {
  defaultTablesByExternalDb,
  TypeOfOriginEnum,
} from '@ikxvxn/databi-sharedtypes';

export const REQUIRED_PARAMETER_PROVIDER = 'quickbooks_desktop' as const;

export function isQuickBooksDesktopTable(tableName: string): boolean {
  return Boolean(
    defaultTablesByExternalDb[TypeOfOriginEnum.quickbooks_desktop]?.some(
      suggestion => suggestion.table === tableName
    )
  );
}

export function getSelectableRequiredParameterNames(tableName: string): string[] {
  const table = defaultTablesByExternalDb[TypeOfOriginEnum.quickbooks_desktop]?.find(
    suggestion => suggestion.table === tableName
  );
  const names = (table?.defaultParams ?? [])
    .filter(
      parameter =>
        parameter.populationMethod === 'excel' || parameter.populationMethod === 'manual'
    )
    .map(parameter => parameter.name)
    .filter((name): name is string => typeof name === 'string' && name.length > 0);

  return [...new Set(names)];
}

export function isMissingRequiredParameterValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim().length === 0;
  if (Array.isArray(value)) return value.length === 0;
  if (value instanceof Date) return false;
  if (typeof value === 'object') return Object.keys(value).length === 0;
  return false;
}

export function getMissingRequiredParameterNames(
  row: Record<string, unknown>,
  requiredParameterNames: readonly string[]
): string[] {
  return requiredParameterNames.filter(name => isMissingRequiredParameterValue(row[name]));
}

export function buildMissingRequiredParameterCondition(
  parameterName: string
): Record<string, unknown> {
  return {
    $or: [
      { [parameterName]: { $exists: false } },
      { [parameterName]: null },
      { [parameterName]: { $type: 'string', $regex: /^\s*$/ } },
      { [parameterName]: { $type: 'array', $size: 0 } },
      { [parameterName]: { $type: 'object', $eq: {} } },
    ],
  };
}

export function buildAnyMissingRequiredParameterCondition(
  requiredParameterNames: readonly string[]
): Record<string, unknown> | undefined {
  if (requiredParameterNames.length === 0) return undefined;
  return {
    $or: requiredParameterNames.map(buildMissingRequiredParameterCondition),
  };
}

/**
 * Expresión de agregación para `$group`/`$cond` equivalente a `isMissingRequiredParameterValue`.
 */
export function buildMissingRequiredParameterExpr(
  parameterName: string
): Record<string, unknown> {
  const fieldRef = `$${parameterName}`;
  return {
    $switch: {
      branches: [
        {
          case: { $in: [{ $type: fieldRef }, ['missing', 'null', 'undefined']] },
          then: true,
        },
        {
          case: { $eq: [{ $type: fieldRef }, 'string'] },
          then: { $eq: [{ $strLenCP: { $trim: { input: fieldRef } } }, 0] },
        },
        {
          case: { $eq: [{ $type: fieldRef }, 'array'] },
          then: { $eq: [{ $size: fieldRef }, 0] },
        },
        {
          case: { $eq: [{ $type: fieldRef }, 'object'] },
          then: { $eq: [{ $size: { $objectToArray: fieldRef } }, 0] },
        },
      ],
      default: false,
    },
  };
}
