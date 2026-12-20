import assert from 'node:assert/strict';
import test from 'node:test';
import axios from 'axios';
import ExcelJS from 'exceljs';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { itemsTableSchema } from '@ikxvxn/databi-sharedtypes';
import { itemImports } from '../externalDbHelpers/quickBooksDesktopItemImports.js';
import DynamicModelRegistry from '../utils/dynamicModelRegistry.js';
import { getTenantConnection } from '../utils/tenantConnection.js';

process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);

test('normaliza las seis entradas sin inferir valores de campos opcionales', () => {
  for (const route of itemImports) {
    const row = route.normalize({
      Id: 'article',
      Name: 'Artículo',
      PricePercent: 0.05,
      Price: null,
      unrelated: true,
    });
    assert.equal(row.PricePercent, 0.05);
    assert.ok(!Object.hasOwn(row, 'Price'));
    assert.ok(!Object.hasOwn(row, 'unrelated'));
    assert.throws(() => route.normalize({ Id: '', Name: 'Sin identidad' }), /Id/);
  }
  const group = itemImports.find(route => route.source.name === 'ItemGroup')!;
  assert.deepEqual(
    group.normalize({
      Id: 'group',
      Name: 'Grupo',
      ItemDesc: 'Paquete',
      ItemLines: [{ ItemId: 'a', Quantity: 2 }],
    }),
    {
      Id: 'group',
      Name: 'Grupo',
      ItemType: 'group',
      SalesDesc: 'Paquete',
      ItemLines: '[{"ItemId":"a","Quantity":2}]',
    }
  );
});

test('sincroniza Items desde las tablas del origen y conserva los parámetros editados', async context => {
  const replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const previousTenantUri = process.env.TENANT_CLUSTER_URI;
  context.after(async () => {
    const { MultiDbManager } = await import('../utils/multiDbManager.js');
    await MultiDbManager.getInstance().closeAll();
    await mongoose.disconnect();
    await replica.stop();
    if (previousTenantUri === undefined) delete process.env.TENANT_CLUSTER_URI;
    else process.env.TENANT_CLUSTER_URI = previousTenantUri;
  });
  process.env.TENANT_CLUSTER_URI = replica.getUri();
  await mongoose.connect(replica.getUri(), { dbName: 'items_import_central' });
  const { Company } = await import('../models/companyModel.js');
  const { default: ExternalDb } = await import('../models/externalDbModel.js');
  const { default: VirtualParam } = await import('../models/virtualParamModel.js');
  const { fullOverwriteSingleDB, getStartupSyncDatabases, overwriteSpecificTables, syncSingleDB } =
    await import('../externalDbHelpers/externalDbGenericMaster.js');
  const { addTableToExternalDb, createExternalDb } = await import('../services/externalDbService.js');
  const { createSyncRun, getSyncRunDetail } = await import('../services/syncRunService.js');
  const { generateParameterTemplate } = await import('../services/virtualParamService.js');
  const { getServerTexts } = await import('../i18n/index.js');
  const company = await Company.create({ name: 'Test', dataDbName: 'items_import_tenant' });
  context.mock.method(VirtualParam, 'distinct', () => {
    throw new Error('MongoDB API Version 1 does not support distinct');
  });
  const definition = {
    name: itemsTableSchema.table,
    params: itemsTableSchema.fields,
    initiallySynced: true,
  };
  const external = await ExternalDb.create({
    name: 'Test',
    endpointUrl: 'https://example.invalid',
    companyId: company._id,
    tables: [definition],
  });
  const dbId = String(external._id);
  const startupSources = await getStartupSyncDatabases();
  assert.equal(startupSources.some(source => String(source._id) === dbId), false);
  const connection = await getTenantConnection('items_import_tenant').asPromise();
  const collection = (name: string) =>
    connection.db!.collection(DynamicModelRegistry.getInstance().getCollectionName(name, dbId));
  await collection('Items').insertOne({
    Id: 'stock',
    Name: 'Antes',
    ItemType: 'inventory',
    QuantityOnHand: 0,
    family: 'Manual',
  });
  await VirtualParam.create({
    externalDbId: dbId,
    tableName: 'Items',
    name: 'family',
    parameterType: 'category',
    populationMethod: 'manual',
  });

  const queries: { sql: string; nextPageToken?: string }[] = [];
  let state: 'initial' | 'changed' | 'conflicting' = 'initial';
  context.mock.method(axios, 'post', async (_url: string, query: (typeof queries)[number]) => {
    queries.push(query);
    if (/FROM ItemInventory\b/.test(query.sql)) {
      if (state === 'changed') return { data: { data: [] } };
      return query.nextPageToken
        ? { data: { data: [{ Id: 'second', Name: 'Segunda página', QuantityOnHand: 0 }] } }
        : {
            data: {
              data: [
                {
                  Id: 'stock',
                  Name: 'Después',
                  TimeModified: '2026-01-01T00:00:00Z',
                  family: 'Proveedor',
                },
              ],
              nextPageToken: 'page-2',
            },
          };
    }
    if (/FROM ItemService\b/.test(query.sql)) {
      if (state === 'changed')
        return {
          data: {
            data: [
              { Id: 'stock', Name: 'Servicio actualizado', TimeModified: '2026-01-02T00:00:00Z' },
            ],
          },
        };
      return {
        data: { data: [{ Id: 'service', Name: 'Servicio', Price: 300, QuantityOnHand: 8 }] },
      };
    }
    return { data: { data: [] } };
  });

  for (const attempt of [0, 1]) {
    const { runId, ...result } = await overwriteSpecificTables(dbId, String(company._id), ['Items']);
    assert.match(runId, /^[0-9a-f]{24}$/i, String(attempt));
    assert.deepEqual(result, { processed: ['Items'], failed: {}, skipped: [] }, String(attempt));
    const run = await getSyncRunDetail(runId, String(company._id));
    assert.equal(run.id, runId);
    assert.equal(run.externalDbId, dbId);
    assert.equal(run.status, 'completed');
    assert.equal(run.tables[0].name, 'Items');
  }
  const manualStock = await collection('Items').findOne({ Id: 'stock' });
  assert.equal(manualStock?.Name, 'Antes');
  assert.equal(manualStock?.family, 'Manual');

  const fullSync = async () => {
    const { id: runId } = await createSyncRun({
      externalDbId: dbId,
      companyId: String(company._id),
      tableNames: ['Items'],
      trigger: 'automatic',
    });
    await fullOverwriteSingleDB(external, { runId });
    return getSyncRunDetail(runId, String(company._id));
  };
  assert.equal((await fullSync()).status, 'completed');
  assert.ok(queries.some(query => query.nextPageToken === 'page-2'));
  assert.ok(queries.every(query => !/FROM Items\b/.test(query.sql)));
  assert.equal(await collection('Items').countDocuments(), 3);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await generateParameterTemplate(dbId, 'Items', 'family', 'text', undefined, undefined, 'es'));
  const sheet = workbook.getWorksheet('Items')!;
  const headers = sheet.getRow(1).values as unknown[];
  const typeColumn = headers.indexOf('Tipo de artículo');
  assert.ok(typeColumn > 0);
  const exportedTypes = new Set<string>();
  sheet.eachRow((row, index) => {
    if (index > 1) exportedTypes.add(row.getCell(typeColumn).text);
  });
  assert.deepEqual(exportedTypes, new Set(['Inventario', 'Servicio']));
  const stock = await collection('Items').findOne({ Id: 'stock' });
  assert.equal(stock?.Name, 'Antes');
  assert.equal(stock?.family, 'Manual');
  assert.equal(stock?.QuantityOnHand, 0);
  const service = await collection('Items').findOne({ Id: 'service' });
  assert.equal(service?.ItemType, 'service');
  assert.ok(!Object.hasOwn(service!, 'QuantityOnHand'));
  const serialized = (await ExternalDb.findById(dbId)).toJSON();
  assert.ok(!Object.hasOwn(serialized.tables[0], 'importCheckpoints'));
  state = 'changed';
  assert.deepEqual(
    (await fullSync()).tables.filter(table => table.status === 'completed').map(table => table.name),
    ['Items']
  );
  state = 'conflicting';
  const conflict = await fullSync();
  assert.equal(conflict.tables[0].status, 'failed');
  assert.equal(conflict.tables[0].errorMessage, getServerTexts().ERR_TABLE_IMPORT_IDENTITY_CONFLICT);
  const changed = await collection('Items').findOne({ Id: 'stock' });
  assert.equal(changed?.ItemType, 'service');
  assert.equal(changed?.family, 'Manual');
  assert.ok(!Object.hasOwn(changed!, 'QuantityOnHand'));
  assert.equal(await collection('Items').countDocuments(), 3);

  state = 'initial';
  const fresh = await createExternalDb({
    name: 'Fuente nueva',
    typeOfOrigin: 'quickbooks_desktop',
    endpointUrl: 'https://example.invalid',
    companyId: company._id,
  });
  const freshId = String(fresh._id);
  const configured = await addTableToExternalDb(freshId, { name: 'Items', params: [] });
  await syncSingleDB(configured);
  const freshMetadata = (await ExternalDb.findById(freshId)).toJSON();
  assert.deepEqual(freshMetadata.tables.map((table: { name: string }) => table.name), ['Items']);
  const freshCollection = (name: string) =>
    connection.db!.collection(DynamicModelRegistry.getInstance().getCollectionName(name, freshId));
  assert.equal(await freshCollection('Items').countDocuments(), 3);
  assert.equal(await freshCollection('ItemInventory').countDocuments(), 0);
  assert.equal(await freshCollection('ItemService').countDocuments(), 0);
});
