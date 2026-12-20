import { IMPORTED_AT_FIELD, prepareImportRecord } from './importDateMetadata.js';

export function buildBulkInsertOnlyOperations(
  uniqueKey: string,
  data: Record<string, unknown>[],
  unset?: Record<string, 1>,
  importedAt?: Date
) {
  return data.map(record => {
    const preparedRecord = prepareImportRecord(record, importedAt);
    const insertRecord = Object.fromEntries(
      Object.entries(preparedRecord).filter(
        ([field]) => field === IMPORTED_AT_FIELD || !unset?.[field]
      )
    );
    return {
      updateOne: {
        filter: { [uniqueKey]: record[uniqueKey] },
        update: { $setOnInsert: insertRecord },
        upsert: true as const,
      },
    };
  });
}

export function buildBulkUpsertOperations(
  uniqueKey: string,
  data: Record<string, unknown>[],
  unset?: Record<string, 1>,
  importedAt?: Date
) {
  const safeUnset = Object.fromEntries(
    Object.entries(unset ?? {}).filter(([field]) => field !== IMPORTED_AT_FIELD)
  );

  return data.map(record => ({
    updateOne: {
      filter: { [uniqueKey]: record[uniqueKey] },
      update: {
        $set: prepareImportRecord(record),
        ...(importedAt ? { $setOnInsert: { [IMPORTED_AT_FIELD]: importedAt } } : {}),
        ...(Object.keys(safeUnset).length > 0 ? { $unset: safeUnset } : {}),
      },
      upsert: true as const,
    },
  }));
}
