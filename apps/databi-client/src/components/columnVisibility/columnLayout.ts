export function applyColumnOrder<T>(
  columns: readonly T[],
  keyOf: (column: T) => string,
  order?: readonly string[],
): T[] {
  const byKey = new Map(columns.map(column => [keyOf(column), column]));
  const result: T[] = [];
  for (const key of order ?? []) {
    const column = byKey.get(key);
    if (column === undefined) continue;
    result.push(column);
    byKey.delete(key);
  }
  return [...result, ...byKey.values()];
}

export function mergeColumnOrder(previous: readonly string[], current: readonly string[]): string[] {
  const active = new Set(current);
  let index = 0;
  return [...previous.map(key => active.has(key) ? current[index++] : key), ...current.slice(index)];
}
export const EMPTY_COLUMN_ORDER: readonly string[] = [];

