export function buildBulkInsertOnlyOperations(
  uniqueKey: string,
  data: Record<string, unknown>[],
  unset?: Record<string, 1>
) {
  return data.map(record => {
    const insertRecord = unset
      ? Object.fromEntries(Object.entries(record).filter(([field]) => !unset[field]))
      : record;
    return {
      updateOne: {
        filter: { [uniqueKey]: record[uniqueKey] },
        update: { $setOnInsert: insertRecord },
        upsert: true as const,
      },
    };
  });
}
