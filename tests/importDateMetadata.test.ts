import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getImportDateBackfillValue,
  prepareImportRecord,
} from '../utils/importDateMetadata.js';

test('prepareImportRecord strips provider values for the reserved import date', () => {
  const importedAt = new Date('2026-11-28T18:00:00.000Z');

  assert.deepEqual(prepareImportRecord({ id: '1', importedAt: 'untrusted' }, importedAt), {
    id: '1',
    importedAt,
  });
  assert.deepEqual(prepareImportRecord({ id: '1', importedAt: 'untrusted' }), { id: '1' });
});

test('getImportDateBackfillValue assigns a stable global half split', () => {
  assert.equal(getImportDateBackfillValue(0, 4).toISOString(), '2026-11-27T18:00:00.000Z');
  assert.equal(getImportDateBackfillValue(1, 4).toISOString(), '2026-11-27T18:00:00.000Z');
  assert.equal(getImportDateBackfillValue(2, 4).toISOString(), '2026-11-28T18:00:00.000Z');
  assert.equal(getImportDateBackfillValue(2, 5).toISOString(), '2026-11-28T18:00:00.000Z');
  assert.throws(() => getImportDateBackfillValue(5, 5), RangeError);
});
