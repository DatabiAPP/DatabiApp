import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import {
  getPreference,
  savePreference,
  deletePreference,
} from '../services/userViewPreferenceService.js';

const mongo = await MongoMemoryServer.create();
await mongoose.connect(mongo.getUri(), { dbName: 'user_view_preferences' });

test.after(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

test('guarda y actualiza la preferencia del usuario para una vista', async () => {
  const userId = new mongoose.Types.ObjectId().toString();
  const externalDbId = new mongoose.Types.ObjectId().toString();
  const scope = {
    userId,
    externalDbId,
    viewType: 'table' as const,
    viewKey: 'Customer',
  };

  assert.deepEqual((await getPreference(scope)).hiddenColumnKeys, []);

  const saved = await savePreference({
    ...scope,
    hiddenColumnKeys: ['Name', 'Name', 'BillAddress.City'],
  });
  assert.deepEqual(saved.hiddenColumnKeys, ['Name', 'BillAddress.City']);
  assert.deepEqual((await getPreference(scope)).hiddenColumnKeys, ['Name', 'BillAddress.City']);

  const updated = await savePreference({ ...scope, hiddenColumnKeys: ['Email'] });
  assert.deepEqual(updated.hiddenColumnKeys, ['Email']);
});

test('aísla preferencias entre usuarios y fuentes', async () => {
  const userId = new mongoose.Types.ObjectId().toString();
  const otherUserId = new mongoose.Types.ObjectId().toString();
  const externalDbId = new mongoose.Types.ObjectId().toString();
  const otherExternalDbId = new mongoose.Types.ObjectId().toString();
  const scope = {
    userId,
    externalDbId,
    viewType: 'report' as const,
    viewKey: 'customer-list',
  };

  await savePreference({ ...scope, hiddenColumnKeys: ['customerName'] });
  assert.deepEqual((await getPreference({ ...scope, userId: otherUserId })).hiddenColumnKeys, []);
  assert.deepEqual(
    (await getPreference({ ...scope, externalDbId: otherExternalDbId })).hiddenColumnKeys,
    []
  );
});

test('restablecer elimina solo la vista solicitada', async () => {
  const userId = new mongoose.Types.ObjectId().toString();
  const externalDbId = new mongoose.Types.ObjectId().toString();
  const tableScope = {
    userId,
    externalDbId,
    viewType: 'table' as const,
    viewKey: 'Customer',
  };
  const reportScope = {
    ...tableScope,
    viewType: 'report' as const,
    viewKey: 'customer-list',
  };

  await savePreference({ ...tableScope, hiddenColumnKeys: ['Name'] });
  await savePreference({ ...reportScope, hiddenColumnKeys: ['customerName'] });
  await deletePreference(tableScope);

  assert.deepEqual((await getPreference(tableScope)).hiddenColumnKeys, []);
  assert.deepEqual((await getPreference(reportScope)).hiddenColumnKeys, ['customerName']);
});

test('el formato se guarda por usuario, fuente y reporte sin modificar las columnas', async () => {
  const scope = {
    userId: new mongoose.Types.ObjectId().toString(),
    externalDbId: new mongoose.Types.ObjectId().toString(),
    viewType: 'report' as const,
    viewKey: 'customer-list',
  };
  assert.equal((await getPreference(scope)).numberFormat, 'standard');
  await savePreference({ ...scope, hiddenColumnKeys: ['customerName'] });
  const saved = await savePreference({ ...scope, numberFormat: 'whole' });
  assert.deepEqual(saved.hiddenColumnKeys, ['customerName']);
  await savePreference({ ...scope, hiddenColumnKeys: ['currency'] });
  assert.equal((await getPreference(scope)).numberFormat, 'whole');

  for (const otherScope of [
    { ...scope, userId: new mongoose.Types.ObjectId().toString() },
    { ...scope, externalDbId: new mongoose.Types.ObjectId().toString() },
    { ...scope, viewKey: 'invoices' },
  ]) {
    assert.equal((await getPreference(otherScope)).numberFormat, 'standard');
  }
  await deletePreference(scope);
  const reset = await getPreference(scope);
  assert.deepEqual(reset.hiddenColumnKeys, []);
  assert.equal(reset.numberFormat, 'whole');
});
