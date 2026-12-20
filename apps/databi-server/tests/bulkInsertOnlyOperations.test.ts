import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildBulkInsertOnlyOperations,
  buildBulkUpsertOperations,
} from '../utils/bulkInsertOnlyOperations.js';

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

test('insert-only operations reserve importedAt for the server timestamp', () => {
  const importedAt = new Date('2026-11-28T18:00:00.000Z');
  const [operation] = buildBulkInsertOnlyOperations(
    'id',
    [{ id: 'new', name: 'Customer', importedAt: 'provider value' }],
    { importedAt: 1 },
    importedAt
  );

  assert.deepEqual(operation.updateOne.update.$setOnInsert, {
    id: 'new',
    name: 'Customer',
    importedAt,
  });
});

test('upserts set importedAt only on insert and exclude it from updates and unsets', () => {
  const importedAt = new Date('2026-11-28T18:00:00.000Z');
  const [operation] = buildBulkUpsertOperations(
    'id',
    [{ id: 'existing', name: 'Updated', importedAt: 'provider value' }],
    { importedAt: 1, removedField: 1 },
    importedAt
  );

  assert.deepEqual(operation.updateOne.update, {
    $set: { id: 'existing', name: 'Updated' },
    $setOnInsert: { importedAt },
    $unset: { removedField: 1 },
  });
});
