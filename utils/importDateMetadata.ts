export const IMPORTED_AT_FIELD = 'importedAt';

const BACKFILL_YESTERDAY = Date.parse('2026-11-27T18:00:00.000Z');
const BACKFILL_TODAY = Date.parse('2026-11-28T18:00:00.000Z');

export function prepareImportRecord(
  record: Record<string, unknown>,
  importedAt?: Date
): Record<string, unknown> {
  const prepared = { ...record };
  delete prepared[IMPORTED_AT_FIELD];
  if (importedAt) prepared[IMPORTED_AT_FIELD] = importedAt;
  return prepared;
}

export function getImportDateBackfillValue(index: number, total: number): Date {
  if (!Number.isInteger(index) || !Number.isInteger(total) || total < 1 || index < 0 || index >= total) {
    throw new RangeError('Import-date backfill index is outside the eligible record count');
  }

  return new Date(index < Math.floor(total / 2) ? BACKFILL_YESTERDAY : BACKFILL_TODAY);
}
