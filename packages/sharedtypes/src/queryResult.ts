import type { IExternalDb } from "./externalDb.js";
export interface IQueryResult {
  data: Record<string, unknown>[];
  db: IExternalDb;
  sql: string;
  nextPageToken: string | undefined;
}

/** Serializa consultas de forma estable: ordena propiedades, conserva el orden de arrays.
 * Se usa para identidad de configuracion/cache, no para datos ni manejo de referencias circulares. */
export function stableSerializeQuery(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(
          Object.entries(item).sort(([left], [right]) => left.localeCompare(right))
        )
      : item
  );
}
