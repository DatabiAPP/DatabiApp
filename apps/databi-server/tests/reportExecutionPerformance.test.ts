import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import type { IExternalDb } from '@ikxvxn/databi-sharedtypes';
import type { Request, Response } from 'express';
import type { ReportContext, ServerReportDefinition } from '../reports/reportTypes.js';

process.env.SESSION_SECRET ??= 'rpt-perf-test-session-secret-32-bytes';
process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);
process.env.MONGOMS_RUNTIME_DOWNLOAD = 'false';

const { Company } = await import('../models/companyModel.js');
const { default: ExternalDb } = await import('../models/externalDbModel.js');
const { default: VirtualParamModel } = await import('../models/virtualParamModel.js');
const { AuthorizationAssignment } = await import('../models/authorizationModels.js');
const { default: CompanyAdvancedSettingsModel } = await import('../models/companyAdvancedSettingsModel.js');
const { getLogModels } = await import('../models/logEventModel.js');
const { default: DynamicModelRegistry } = await import('../utils/dynamicModelRegistry.js');
const { AppError } = await import('../utils/appError.js');
const { signSession } = await import('../utils/sessionToken.js');
const { SESSION_COOKIE_NAME } = await import('../utils/sessionUtils.js');
const { getTenantConnection } = await import('../utils/tenantConnection.js');
const { MultiDbManager } = await import('../utils/multiDbManager.js');
const {
  InMemoryReportExecutionCacheStore,
  REPORT_DATA_REVISION_HEADER,
  bumpCompanyReportDataRevision,
  getReportExecutionCache,
  setReportExecutionCacheStore,
} = await import('../reports/reportExecutionCache.js');
const { getReportStrategy } = await import('../reports/reportRegistry.js');
const { default: customerListReportStrategy } = await import('../reports/strategies/customerListReportStrategy.js');
const { executeReport } = await import('../services/reportService.js');
const reportController = await import('../controllers/reportController.js');
const { applyReportQuery, validateReportOptionFilters } = await import('../reports/reportQuery.js');
const { generateReportFile } = await import('../reports/exportPipeline.js');
const { loadCustomerMetadata } = await import('../reports/reportModelUtils.js');
const { queryItemDocumentActivity } = await import('../reports/noSalesReportUtils.js');

test('InMemoryReportExecutionCacheStore enforces LRU, byte budget, oversized skip, TTL, single-flight, error skip, and tenant isolation', async () => {
  const store = new InMemoryReportExecutionCacheStore({
    ttlMs: 1_000,
    maxEntries: 2,
    maxEntryBytes: 500,
    maxTotalBytes: 900,
  });

  // LRU eviction by maxEntries
  store.set('a', { v: 1 }, { companyId: 'c1' });
  store.set('b', { v: 2 }, { companyId: 'c1' });
  assert.deepEqual(store.get('a'), { v: 1 }); // promote 'a'
  store.set('c', { v: 3 }, { companyId: 'c2' }); // evicts 'b'
  assert.equal(store.get('b'), undefined);
  assert.deepEqual(store.get('a'), { v: 1 });
  assert.deepEqual(store.get('c'), { v: 3 });

  // Oversized entry bypasses cache
  store.set('big', { text: 'x'.repeat(1_000) }, { companyId: 'c1' });
  assert.equal(store.get('big'), undefined);
  assert.equal(store.getStats().oversizedSkips, 1);

  // Tenant isolation on invalidateCompany
  store.invalidateCompany('c1');
  assert.equal(store.get('a'), undefined);
  assert.deepEqual(store.get('c'), { v: 3 });

  // Single-flight deduplication
  let calls = 0;
  const [r1, r2] = await Promise.all([
    store.getOrCompute('sf', async () => {
      calls += 1;
      await new Promise(resolve => setTimeout(resolve, 15));
      return { ok: true };
    }, { companyId: 'c2' }),
    store.getOrCompute('sf', async () => {
      calls += 1;
      return { ok: false };
    }, { companyId: 'c2' }),
  ]);
  assert.equal(calls, 1);
  assert.deepEqual(r1, { ok: true });
  assert.deepEqual(r2, { ok: true });

  // Rejected promises are never cached
  let failingCalls = 0;
  await assert.rejects(
    store.getOrCompute('err', async () => {
      failingCalls += 1;
      throw new Error('boom');
    }, { companyId: 'c2' }),
    /boom/
  );
  const recovered = await store.getOrCompute('err', async () => {
    failingCalls += 1;
    return { recovered: true };
  }, { companyId: 'c2' });
  assert.equal(failingCalls, 2);
  assert.deepEqual(recovered, { recovered: true });

  // TTL expiry
  store.set('short', { v: 9 }, { companyId: 'c2', ttlMs: 15 });
  await new Promise(resolve => setTimeout(resolve, 25));
  assert.equal(store.get('short'), undefined);
});

test('applyReportQuery skips updateSummary recomputation when unfiltered and recalculates when filtered', () => {
  const definition: ServerReportDefinition = {
    key: 'test-report',
    name: 'Test Report',
    endpoint: '/reports/test-report/run',
    columns: [
      { key: 'customer', label: 'Customer', type: 'string' },
      { key: 'currency', label: 'Currency', type: 'string' },
      { key: 'total', label: 'Total', type: 'number' },
    ],
    filters: [],
  };
  const precomputedSummary = {
    label: 'Total general',
    values: { total: 300 },
  };
  const result = {
    report: 'test-report',
    filters: {},
    data: [
      { customer: 'Alpha', currency: 'USD', total: 100 },
      { customer: 'Beta', currency: 'CRC', total: 200 },
    ],
    summary: precomputedSummary,
  };

  const unfiltered = applyReportQuery(result, { page: 1, pageSize: 1 }, definition, 'Total general', { paginate: true });
  assert.equal(unfiltered.summary, precomputedSummary);
  assert.equal(unfiltered.data.length, 1);
  assert.equal(unfiltered.pagination.totalPages, 2);

  const filtered = applyReportQuery(result, { search: 'Alpha', page: 1, pageSize: 50 }, definition, 'Total general', { paginate: true });
  assert.notEqual(filtered.summary, precomputedSummary);
  assert.deepEqual(filtered.summary, {
    label: 'Total general',
    values: {},
    valuesByCurrency: { USD: { total: 100 } },
  });
});

test('option filters use OR and exclude-all within fields, and AND before totals and pagination', () => {
  const definition: ServerReportDefinition = {
    key: 'options-test', name: 'Options', endpoint: '/reports/options-test/run', filters: [],
    parameters: [
      { key: 'brand', name: 'Brand', type: 'category', tableName: 'items' },
      { key: 'address.province', name: 'Province', type: 'geolocation', tableName: 'customers' },
    ],
    columns: [{ key: 'total', label: 'Total', type: 'number' }],
  };
  const data = [
    { brand: 'A', address: { province: 'X' }, total: 10 },
    { brand: 'b', 'address.province': 'Y', total: 20 },
    { brand: 'A', 'address.province': 'Z', total: 40 },
    { brand: 'C', 'address.province': 'X', total: 80 },
    { brand: 'A', 'address.province': 'X', total: 150, rowType: 'subtotal' },
  ];
  const result = { report: definition.key, filters: {}, data };
  const optionFilters = validateReportOptionFilters([
    { key: 'brand', operator: 'equals', values: ['A', 'B', 'A'] },
    { key: 'address.province', operator: 'notEquals', values: ['Z', 'W'] },
  ], definition);
  const page = applyReportQuery(result, { pageSize: 1, page: 2 }, definition, undefined, { optionFilters });
  const all = applyReportQuery(result, {}, definition, undefined, { optionFilters, paginate: false });
  assert.deepEqual(page.data, [data[1]]);
  assert.deepEqual(all.data, data.slice(0, 2));
  assert.equal(page.pagination.totalItems, 2);
  assert.deepEqual(page.summary, { label: 'Total general', values: { total: 30 } });
  for (const invalid of [
    [{ key: 'unauthorized', operator: 'equals', values: [] }],
    [{ key: 'brand', operator: 'contains', values: ['A'] }],
    [{ key: 'brand', operator: 'equals', values: [42] }],
    [{ key: 'total', operator: 'equals', values: ['10'] }],
  ]) {
    assert.throws(() => validateReportOptionFilters(invalid, definition), AppError);
  }
});

test('reportController caches strategy executions across pages 1..4, suppresses continuation logs, emits X-Databi-Report-Rev, and invalidates on revision bump', async t => {
  const previousStore = getReportExecutionCache();
  const previousTenantUri = process.env.TENANT_CLUSTER_URI;
  const testStore = new InMemoryReportExecutionCacheStore({ ttlMs: 60_000, maxEntries: 16 });
  setReportExecutionCacheStore(testStore);

  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.TENANT_CLUSTER_URI = mongo.getUri();
  t.after(async () => {
    setReportExecutionCacheStore(previousStore);
    if (previousTenantUri === undefined) delete process.env.TENANT_CLUSTER_URI;
    else process.env.TENANT_CLUSTER_URI = previousTenantUri;
    await MultiDbManager.getInstance().closeAll();
    await mongo.stop();
  });

  const companyId = new mongoose.Types.ObjectId().toString();
  const externalDbId = new mongoose.Types.ObjectId().toString();
  let revision = 3;
  const externalDb = {
    _id: externalDbId,
    companyId,
    name: 'QB Principal',
    typeOfOrigin: 'quickbooks_desktop',
    tables: [{ name: 'Customer', params: [] }],
  } as unknown as IExternalDb;

  let externalDbFindManyCalls = 0;
  t.mock.method(ExternalDb, 'findById', () => ({ lean: () => ({ exec: async () => externalDb }) }));
  t.mock.method(ExternalDb, 'find', (filter: Record<string, unknown>) => {
    if (!('homeCurrency' in filter)) {
      externalDbFindManyCalls += 1;
    }
    return {
      select: () => ({ lean: () => ({ exec: async () => [] }) }),
      lean: () => ({ exec: async () => [externalDb] }),
    };
  });
  t.mock.method(Company, 'exists', async () => ({ _id: companyId }));
  t.mock.method(Company, 'findById', () => ({
    select: () => ({
      lean: () => ({ exec: async () => ({ dataDbName: 'rpt_perf_cache', reportDataRevision: revision }) }),
    }),
  }));
  t.mock.method(Company, 'findOneAndUpdate', () => {
    revision += 1;
    return { lean: () => ({ exec: async () => ({ reportDataRevision: revision }) }) };
  });
  t.mock.method(CompanyAdvancedSettingsModel, 'findOne', () => ({ lean: () => ({ exec: async () => null }) }));
  t.mock.method(AuthorizationAssignment, 'exists', async () => null);
  t.mock.method(VirtualParamModel, 'find', () => ({
    select: () => ({ lean: () => ({ exec: async () => [] }) }),
  }));

  // Direct service call without authorizedCompanyId stays fail-closed (403)
  await assert.rejects(
    executeReport('customer-list', externalDbId, 'unauth-user', {}, 'es'),
    (error: unknown) => error instanceof AppError && error.status === 403
  );
  // Mismatched authorizedCompanyId stays fail-closed (403)
  await assert.rejects(
    executeReport('customer-list', externalDbId, 'user-1', {}, 'es', {
      authorizedCompanyId: new mongoose.Types.ObjectId().toString(),
    }),
    (error: unknown) => error instanceof AppError && error.status === 403
  );

  // Source scope: single-source strategies skip ExternalDb.find({ companyId })
  assert.equal(getReportStrategy('sales', 'quickbooks_desktop').sourceScope, 'companyOriginSources');
  assert.equal(getReportStrategy('total-billing', 'quickbooks_desktop').sourceScope, 'companyOriginSources');
  assert.equal(getReportStrategy('customer-list', 'quickbooks_desktop').sourceScope, undefined);

  const tenantConn = getTenantConnection('rpt_perf_cache');
  const registry = DynamicModelRegistry.getInstance();
  const customerModel = registry.getDynamicModel(
    tenantConn,
    registry.getCollectionName('Customer', externalDbId),
    [],
    'Customer'
  );
  await customerModel.collection.insertMany(
    Array.from({ length: 4 }, (_, index) => ({
      Id: `c-${index + 1}`,
      Name: `Cliente ${index + 1}`,
      FullName: `Cliente ${index + 1}`,
      ParentId: null,
      Sublevel: 0,
      IsActive: index % 2 === 0,
      Balance: 100,
      CreditLimit: 500,
      CurrencyName: 'CRC',
    }))
  );

  let strategyCalls = 0;
  const origExecute = customerListReportStrategy.execute.bind(customerListReportStrategy);
  t.mock.method(customerListReportStrategy, 'execute', async (filters: Record<string, unknown>, context: ReportContext) => {
    strategyCalls += 1;
    return origExecute(filters, context);
  });

  const sessionCookie = signSession({
    user: { id: 'user-1', name: 'Test', email: 'test@example.com', companyIds: [companyId] },
    provider: 'local',
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
  });

  const invokeRun = async (page: number) => {
    const headers = new Map<string, string>();
    let payload: unknown;
    const req = {
      cookies: { [SESSION_COOKIE_NAME]: sessionCookie },
      headers: {},
      validated: {
        params: { reportKey: 'customer-list' },
        body: { externalDbId, filters: {}, page, pageSize: 1 },
      },
    } as unknown as Request;
    const res = {
      locals: {
        lang: 'es',
        requestId: `req-${page}`,
        authorizedCompany: { companyId },
      },
      setHeader: (name: string, value: string) => {
        headers.set(name, value);
      },
      json: (body: unknown) => {
        payload = body;
      },
    } as unknown as Response;

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const origJson = res.json;
      res.json = (body: unknown) => {
        origJson(body);
        if (!settled) {
          settled = true;
          resolve();
        }
        return res;
      };
      reportController.executeReport(req, res, (err?: unknown) => {
        if (err && !settled) {
          settled = true;
          reject(err);
        }
      });
    });
    return { headers, payload };
  };

  for (const page of [1, 2, 3, 4]) {
    const { headers, payload } = await invokeRun(page);
    assert.equal(headers.get(REPORT_DATA_REVISION_HEADER), `${companyId}:3`);
    assert.equal((payload as { data: unknown[] }).data.length, 1);
    assert.equal((payload as { pagination: { totalPages: number } }).pagination.totalPages, 4);
  }
  assert.equal(strategyCalls, 1);
  assert.equal(externalDbFindManyCalls, 0);

  // Wait briefly for deferred low-latency log write and assert exactly 1 log persisted for pages 1..4.
  await new Promise(resolve => setTimeout(resolve, 100));
  const { LogEvent } = getLogModels(getTenantConnection('rpt_perf_cache'));
  let persistedCount = 0;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    persistedCount = await LogEvent.countDocuments({ companyId, actionCode: 'report.query.executed' }).exec();
    if (persistedCount >= 1) break;
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  await new Promise(resolve => setTimeout(resolve, 50));
  persistedCount = await LogEvent.countDocuments({ companyId, actionCode: 'report.query.executed' }).exec();
  assert.equal(persistedCount, 1);

  // Bumping Company.reportDataRevision invalidates cache and forces re-execution
  const nextRev = await bumpCompanyReportDataRevision(companyId);
  assert.equal(nextRev, 4);
  const afterBump = await invokeRun(1);
  assert.equal(afterBump.headers.get(REPORT_DATA_REVISION_HEADER), `${companyId}:4`);
  assert.equal(strategyCalls, 2);
  const filters = { optionFilters: [{ key: 'IsActive', operator: 'equals', values: ['true'] }] };
  const visiblePage = await executeReport('customer-list', externalDbId, 'user-1',
    { ...filters, page: 2, pageSize: 1 }, 'es', { authorizedCompanyId: companyId });
  const exportRows = await executeReport('customer-list', externalDbId, 'user-1',
    filters, 'es', { authorizedCompanyId: companyId, paginate: false });
  assert.deepEqual(exportRows.data.map(row => (row as { Id: string }).Id), ['c-1', 'c-3']);
  assert.deepEqual(visiblePage.data, exportRows.data.slice(1));
  const file = await generateReportFile(
    customerListReportStrategy.definition, exportRows, 'csv', ['Id']
  );
  const csv = Buffer.from(file.body).toString('utf8');
  assert.match(csv, /c-1/);
  assert.match(csv, /c-3/);
  assert.doesNotMatch(csv, /c-[24]/);
  assert.equal(strategyCalls, 2);
  await new Promise(resolve => setTimeout(resolve, 50));
});

test('DynamicModelRegistry creates tenant indexes that produce IXSCAN plans', async t => {
  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const conn = await mongoose.createConnection(mongo.getUri(), { dbName: 'tenant_idx_test' }).asPromise();
  t.after(async () => {
    await conn.close();
    await mongo.stop();
  });

  const registry = DynamicModelRegistry.getInstance();
  const dbId = new mongoose.Types.ObjectId().toString();
  const invoiceModel = registry.getDynamicModel(
    conn,
    registry.getCollectionName('Invoice', dbId),
    [
      { name: 'Id', type: 'string', isKey: true },
      { name: 'TxnDate', type: 'date', isKey: false },
      { name: 'IsPaid', type: 'boolean', isKey: false },
      { name: 'BalanceRemaining', type: 'number', isKey: false },
    ],
    'Invoice'
  );
  const lineModel = registry.getDynamicModel(
    conn,
    registry.getCollectionName('InvoiceLineItem', dbId),
    [
      { name: 'Id', type: 'string', isKey: true },
      { name: 'InvoiceId', type: 'string', isKey: false },
    ],
    'InvoiceLineItem'
  );
  const itemsModel = registry.getDynamicModel(
    conn,
    registry.getCollectionName('Items', dbId),
    [
      { name: 'Id', type: 'string', isKey: true },
      { name: 'Name', type: 'string', isKey: false },
      { name: 'ItemType', type: 'string', isKey: false },
    ],
    'Items'
  );

  await Promise.all([invoiceModel.createIndexes(), lineModel.createIndexes(), itemsModel.createIndexes()]);
  await invoiceModel.collection.insertMany([
    { Id: 'i1', TxnDate: new Date('2026-01-10T00:00:00Z'), IsPaid: false, BalanceRemaining: 100 },
    { Id: 'i2', TxnDate: new Date('2026-02-10T00:00:00Z'), IsPaid: true, BalanceRemaining: 0 },
  ]);
  await lineModel.collection.insertOne({ Id: 'l1', InvoiceId: 'i1' });
  await itemsModel.collection.insertOne({ Id: 'it1', Name: 'SKU-1', ItemType: 'Inventory' });

  const planContainsIxscan = (plan: unknown): boolean => JSON.stringify(plan).includes('"stage":"IXSCAN"');
  const dateExplain = await invoiceModel.collection
    .find({ TxnDate: { $gte: new Date('2026-01-01T00:00:00Z'), $lt: new Date('2026-02-01T00:00:00Z') } })
    .explain('executionStats');
  const agingExplain = await invoiceModel.collection
    .find({ IsPaid: false, BalanceRemaining: { $gt: 0 }, TxnDate: { $gte: new Date('2026-01-01T00:00:00Z') } })
    .explain('executionStats');
  const lineExplain = await lineModel.collection.find({ InvoiceId: 'i1' }).explain('executionStats');
  const itemExplain = await itemsModel.collection.find({ ItemType: 'Inventory', Name: 'SKU-1' }).explain('executionStats');

  assert.equal(planContainsIxscan(dateExplain), true);
  assert.equal(planContainsIxscan(agingExplain), true);
  assert.equal(planContainsIxscan(lineExplain), true);
  assert.equal(planContainsIxscan(itemExplain), true);
});

test('loadCustomerMetadata reads Customer once and returns both consolidation and hierarchy', async t => {
  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const conn = await mongoose.createConnection(mongo.getUri(), { dbName: 'cust_meta_test' }).asPromise();
  t.after(async () => {
    await conn.close();
    await mongo.stop();
  });

  const sourceId = new mongoose.Types.ObjectId().toString();
  const externalDb = {
    _id: sourceId,
    companyId: new mongoose.Types.ObjectId().toString(),
    typeOfOrigin: 'quickbooks_desktop',
    tables: [{ name: 'Customer', params: [] }],
  } as unknown as IExternalDb;
  const registry = DynamicModelRegistry.getInstance();
  const customerModel = registry.getDynamicModel(conn, registry.getCollectionName('Customer', sourceId), [], 'Customer');
  await customerModel.collection.insertMany([
    { Id: 'root-1', Name: 'Root', FullName: 'Root', ParentId: null, Sublevel: 0, consolidatedCustomer: 'Grupo A' },
    { Id: 'child-1', Name: 'Child', FullName: 'Root:Child', ParentId: 'root-1', Sublevel: 1 },
  ]);

  let findCalls = 0;
  const origFind = customerModel.collection.find.bind(customerModel.collection);
  t.mock.method(customerModel.collection, 'find', (...args: Parameters<typeof origFind>) => {
    findCalls += 1;
    return origFind(...args);
  });

  const metadata = await loadCustomerMetadata(externalDb, conn);
  assert.equal(findCalls, 1);
  assert.equal(metadata.consolidation.byId.get('root-1'), 'Grupo A');
  assert.equal(metadata.hierarchy.root('child-1'), 'root-1');
});

test('queryItemDocumentActivity eliminates per-line $lookup, enforces 422 ITEM_REFERENCE_UNRESOLVED, and ignores future-dated unresolved docs', async t => {
  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const conn = await mongoose.createConnection(mongo.getUri(), { dbName: 'items_no_sales_test' }).asPromise();
  t.after(async () => {
    await conn.close();
    await mongo.stop();
  });

  const sourceId = new mongoose.Types.ObjectId().toString();
  const externalDb = {
    _id: sourceId,
    companyId: new mongoose.Types.ObjectId().toString(),
    typeOfOrigin: 'quickbooks_desktop',
    tables: ['Items', 'Invoice', 'InvoiceLineItem'].map(name => ({ name, params: [] })),
  } as unknown as IExternalDb;
  const coll = (name: string) =>
    conn.collection(DynamicModelRegistry.getInstance().getCollectionName(name, sourceId));

  await coll('Items').insertMany([
    { Id: 'i-inv', Name: 'INV-1', ItemType: 'inventory' },
    { Id: 'i-svc', Name: 'SVC-1', ItemType: 'service' },
    { Id: 'i-dup', Name: 'DUP-1', ItemType: 'inventory' },
    { Id: 'i-dup', Name: 'DUP-1', ItemType: 'inventory' },
    { Id: 'i-unk', Name: 'UNK-1', ItemType: 'MysteryType' },
  ]);
  await coll('Invoice').insertMany([
    { Id: 'inv-1', TxnDate: new Date('2026-01-10T00:00:00Z') },
    { Id: 'inv-2', TxnDate: new Date('2026-01-20T00:00:00Z') },
    { Id: 'inv-future', TxnDate: new Date('2026-06-01T00:00:00Z') },
  ]);
  await coll('InvoiceLineItem').insertMany([
    { InvoiceId: 'inv-1', ItemId: 'i-inv', ItemName: 'INV-1', Quantity: 2 },
    { InvoiceId: 'inv-2', ItemId: 'i-inv', ItemName: 'INV-1', Quantity: 5 },
    { InvoiceId: 'inv-2', ItemId: 'i-svc', ItemName: 'SVC-1', Quantity: 1 },
    // Future-dated missing reference MUST NOT trigger 422 when endExclusive < 2026-06-01
    { InvoiceId: 'inv-future', ItemId: 'missing-future', ItemName: 'FUTURE', Quantity: 1 },
  ]);

  const context: ReportContext = {
    companyId: String(externalDb.companyId),
    externalDb,
    externalDbs: [externalDb],
    tenantConnection: conn,
    companySettings: {
      baseCurrency: 'CRC',
      enabledItemTypes: ['inventory'],
      consolidatedCustomer: false,
      sources: [],
    },
    lang: 'es',
  };

  const result = await queryItemDocumentActivity(
    context,
    'Invoice',
    'InvoiceLineItem',
    'InvoiceId',
    new Date('2026-01-15T00:00:00Z'),
    new Date('2026-02-01T00:00:00Z'),
    true
  );
  assert.equal(result.length, 1);
  assert.equal(result[0]?._id.itemId, 'i-inv');
  assert.equal(result[0]?.soldInPeriod, true);
  assert.equal(result[0]?.lastQuantity, 5);

  // Missing ref in range -> 422
  await coll('InvoiceLineItem').insertOne({ InvoiceId: 'inv-2', ItemId: 'missing-now', ItemName: 'MISS', Quantity: 1 });
  await assert.rejects(
    queryItemDocumentActivity(context, 'Invoice', 'InvoiceLineItem', 'InvoiceId', new Date('2026-01-01T00:00:00Z'), new Date('2026-02-01T00:00:00Z'), true),
    (err: unknown) => err instanceof AppError && err.status === 422 && err.code === 'ITEM_REFERENCE_UNRESOLVED'
  );

  // Duplicate ItemId match -> 422
  await coll('InvoiceLineItem').deleteOne({ ItemId: 'missing-now' });
  await coll('InvoiceLineItem').insertOne({ InvoiceId: 'inv-2', ItemId: 'i-dup', ItemName: 'DUP-1', Quantity: 1 });
  await assert.rejects(
    queryItemDocumentActivity(context, 'Invoice', 'InvoiceLineItem', 'InvoiceId', new Date('2026-01-01T00:00:00Z'), new Date('2026-02-01T00:00:00Z'), true),
    (err: unknown) => err instanceof AppError && err.status === 422 && err.code === 'ITEM_REFERENCE_UNRESOLVED'
  );

  // Unknown ItemType -> 422
  await coll('InvoiceLineItem').deleteOne({ ItemId: 'i-dup' });
  await coll('InvoiceLineItem').insertOne({ InvoiceId: 'inv-2', ItemId: 'i-unk', ItemName: 'UNK-1', Quantity: 1 });
  await assert.rejects(
    queryItemDocumentActivity(context, 'Invoice', 'InvoiceLineItem', 'InvoiceId', new Date('2026-01-01T00:00:00Z'), new Date('2026-02-01T00:00:00Z'), true),
    (err: unknown) => err instanceof AppError && err.status === 422 && err.code === 'ITEM_REFERENCE_UNRESOLVED'
  );
});
