/**
 * Mapa estático de tablas y campos visibles por origen.
 *
 * Se calcula UNA SOLA VEZ al cargar el módulo (patrón módulo-singleton).
 * No requiere llamadas al servidor ni recálculo en tiempo de ejecución.
 * Fuente de verdad: `defaultTablesByExternalDb` de @ikxvxn/databi-sharedtypes.
 */
import { defaultTablesByExternalDb, TypeOfOriginEnum } from '@ikxvxn/databi-sharedtypes';
import type { DataSourceListTable, IParam, ITablexParamsSuggestions } from '@ikxvxn/databi-sharedtypes';
import { toEnumValue, findByNormalizedKey } from '@/lib/utils';

/** Información de un campo dentro de una tabla visible. */
export interface VisibleFieldInfo extends IParam {
  /** Nombre de visualización (alias si existe, sino name). */
  displayName: string;
}

/** Info de una tabla visible para un origen dado. */
export interface VisibleTableInfo {
  /** Nombre de la tabla (igual al usado en la BD). */
  name: string;
  /** Alias legible de la tabla. */
  alias: string;
  /** Indica si la tabla es visible para los usuarios finales. */
  visible: boolean;
  detailPresentation?: ITablexParamsSuggestions['detailPresentation'];
  /** Campos de la tabla, indexados por nombre. */
  fieldsByName: ReadonlyMap<string, VisibleFieldInfo>;
  /** Conjunto de nombres de campos (para lookup O(1)). */
  fieldNames: ReadonlySet<string>;
}

// ---------------------------------------------------------------------------
// Construcción del índice (se ejecuta una sola vez al cargar el módulo)
// ---------------------------------------------------------------------------

type OriginTableMap = ReadonlyMap<string, VisibleTableInfo>;

// `typeOfOrigin` llega normalizado a número desde dataSourceSlice; el string solo cubre callers sueltos.
export function resolveOriginKey(
  origin: string | number | undefined
): TypeOfOriginEnum | undefined {
  const value = toEnumValue(TypeOfOriginEnum, origin, NaN);
  return Number.isNaN(value) ? undefined : (value as TypeOfOriginEnum);
}

const _index = new Map<TypeOfOriginEnum, OriginTableMap>();

for (const [originKey, tables] of Object.entries(defaultTablesByExternalDb)) {
  const origin = Number(originKey) as TypeOfOriginEnum;
  const tableMap = new Map<string, VisibleTableInfo>();

  for (const t of tables) {
    const fieldsByName = new Map<string, VisibleFieldInfo>();
    for (const f of t.fields) {
      fieldsByName.set(f.name, {
        ...f,
        displayName: f.alias ?? f.name,
      });
    }
    tableMap.set(t.table, {
      name: t.table,
      alias: t.alias,
      visible: t.visible === true,
      detailPresentation: t.detailPresentation,
      fieldsByName,
      fieldNames: new Set(fieldsByName.keys()),
    });
  }

  _index.set(origin, tableMap);
}

/**
 * Índice completo: por origen → por nombre de tabla → `VisibleTableInfo`.
 * Solo incluye tablas presentes en `defaultTablesByExternalDb` (independientemente de `visible`).
 * La visibilidad a nivel de tabla la controla `companyService` en el servidor.
 */
export const visibleSchemaByOrigin: ReadonlyMap<TypeOfOriginEnum, OriginTableMap> = _index;

// ---------------------------------------------------------------------------
// Helpers de conveniencia
// ---------------------------------------------------------------------------

export type SourceTableOption = Pick<DataSourceListTable, 'name' | 'alias' | 'initiallySynced'>;

export function getSourceTableOptions(source?: {
  tables: SourceTableOption[] | null;
  typeOfOrigin?: number;
} | null): SourceTableOption[] {
  if (source?.tables?.length) return source.tables;
  const origin = resolveOriginKey(source?.typeOfOrigin);
  if (origin === undefined) return [];
  return (defaultTablesByExternalDb[origin] ?? []).map((table) => ({
    name: table.table,
    alias: table.alias,
    initiallySynced: true,
  }));
}

/**
 * Devuelve la info de una tabla según su origen, o `undefined` si no existe.
 */
export function getTableInfo(
  origin: TypeOfOriginEnum | string | number | undefined,
  tableName: string
): VisibleTableInfo | undefined {
  const originKey = resolveOriginKey(origin);
  if (originKey === undefined) return undefined;

  const tableMap = _index.get(originKey);
  if (!tableMap) return undefined;

  const direct = tableMap.get(tableName);
  if (direct) return direct;

  return findByNormalizedKey(tableMap, tableName);
}

/**
 * Devuelve solo los nombres de tablas marcadas con `visible === true` para un origen.
 */
export function getVisibleTableNames(
  origin: TypeOfOriginEnum | string | number | undefined
): ReadonlySet<string> {
  const resolvedOrigin = resolveOriginKey(origin);
  const tableMap = resolvedOrigin === undefined ? undefined : _index.get(resolvedOrigin);
  if (!tableMap) return new Set();

  const names = new Set<string>();
  for (const [name, info] of tableMap) {
    if (info.visible) names.add(name);
  }
  return names;
}

/**
 * Devuelve el conjunto de nombres de campos conocidos para una tabla.
 * Útil para separar columnas "visibles" de "ocultas" en el modal de detalle.
 */
export function getKnownFieldNames(
  origin: TypeOfOriginEnum | string | number | undefined,
  tableName: string
): ReadonlySet<string> {
  return getTableInfo(origin, tableName)?.fieldNames ?? new Set();
}

/**
 * Dado el conjunto de claves de un registro, devuelve las que NO están
 * en `defaultTablesByExternalDb` para esa tabla (= campos "ocultos").
 */
export function getHiddenFieldKeys(
  origin: TypeOfOriginEnum | string | number | undefined,
  tableName: string,
  rowKeys: string[]
): string[] {
  const known = getKnownFieldNames(origin, tableName);
  return rowKeys.filter((k) => k !== '_id' && !known.has(k));
}
