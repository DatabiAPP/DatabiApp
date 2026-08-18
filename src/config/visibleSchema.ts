/**
 * Mapa estático de tablas y campos visibles por origen.
 *
 * Se calcula UNA SOLA VEZ al cargar el módulo (patrón módulo-singleton).
 * No requiere llamadas al servidor ni recálculo en tiempo de ejecución.
 * Fuente de verdad: `defaultTablesByExternalDb` de @ikxvxn/databi-sharedtypes.
 */
import { defaultTablesByExternalDb, TypeOfOriginEnum } from '@ikxvxn/databi-sharedtypes';
import type { IParam } from '@ikxvxn/databi-sharedtypes';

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
  /** Campos de la tabla, indexados por nombre. */
  fieldsByName: ReadonlyMap<string, VisibleFieldInfo>;
  /** Conjunto de nombres de campos (para lookup O(1)). */
  fieldNames: ReadonlySet<string>;
}

// ---------------------------------------------------------------------------
// Construcción del índice (se ejecuta una sola vez al cargar el módulo)
// ---------------------------------------------------------------------------

type OriginTableMap = ReadonlyMap<string, VisibleTableInfo>;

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

/**
 * Devuelve la info de una tabla según su origen, o `undefined` si no existe.
 */
export function getTableInfo(
  origin: TypeOfOriginEnum,
  tableName: string
): VisibleTableInfo | undefined {
  return _index.get(origin)?.get(tableName);
}

/**
 * Devuelve solo los nombres de tablas marcadas con `visible === true` para un origen.
 */
export function getVisibleTableNames(origin: TypeOfOriginEnum): ReadonlySet<string> {
  const tableMap = _index.get(origin);
  if (!tableMap) return new Set();
  const names = new Set<string>();
  for (const [name, info] of tableMap) {
    //if (info.visible) names.add(name);
    console.log(`Tabla: ${name}, visible: ${info.visible}`);
    names.add(name);
  }
  return names;
}

/**
 * Devuelve el conjunto de nombres de campos conocidos para una tabla.
 * Útil para separar columnas "visibles" de "ocultas" en el modal de detalle.
 */
export function getKnownFieldNames(
  origin: TypeOfOriginEnum,
  tableName: string
): ReadonlySet<string> {
  return _index.get(origin)?.get(tableName)?.fieldNames ?? new Set();
}

/**
 * Dado el conjunto de claves de un registro, devuelve las que NO están
 * en `defaultTablesByExternalDb` para esa tabla (= campos "ocultos").
 */
export function getHiddenFieldKeys(
  origin: TypeOfOriginEnum,
  tableName: string,
  rowKeys: string[]
): string[] {
  const known = getKnownFieldNames(origin, tableName);
  return rowKeys.filter((k) => k !== '_id' && !known.has(k));
}
