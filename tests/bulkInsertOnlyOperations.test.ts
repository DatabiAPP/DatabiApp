import assert from 'node:assert/strict';
import test from 'node:test';
import { buildBulkInsertOnlyOperations } from '../utils/bulkInsertOnlyOperations.js';

test('insert-only bulk operations set values only when the unique key is new', () => {
  const [operation] = buildBulkInsertOnlyOperations(
    'id',
    [{ id: 'existing', name: 'Updated name', unused: 'value' }],
    { unused: 1 }
  );

  assert.deepEqual(operation, {
    updateOne: {
      filter: { id: 'existing' },
      update: {
        $setOnInsert: { id: 'existing', name: 'Updated name' },
      },
      upsert: true,
    },
  });
});
