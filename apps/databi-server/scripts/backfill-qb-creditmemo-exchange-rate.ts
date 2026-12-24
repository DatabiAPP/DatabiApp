import 'dotenv/config';
import dns from 'node:dns';
import axios from 'axios';
import mongoose from 'mongoose';
import type { AnyBulkWriteOperation, Document } from 'mongodb';
import type { IExternalDb, ITable } from '@ikxvxn/databi-sharedtypes';
import { reconcileQuickBooksCurrencyParams } from '../externalDbHelpers/quickBooksDesktopHandler.js';
import { decrypt } from '../utils/encryptationUtils.js';
import { sanitizeName } from '../utils/sanitizeUtils.js';

const dnsServers = (process.env.MONGODB_DNS_SERVERS ?? '1.1.1.1,1.0.0.1')
  .split(',')
  .map(server => server.trim())
  .filter(Boolean);
if (dnsServers.length) dns.setServers(dnsServers);

interface CompanyRecord extends Document {
  _id: mongoose.Types.ObjectId;
  dataDbName?: string;
}

interface CreditMemoDoc extends Document {
  Id?: string;
  RefNumber?: string;
  TxnDate?: Date | string;
  CustomerName?: string;
  CurrencyName?: string;
  CurrencyId?: string;
  Subtotal?: number | string | null;
  TotalAmount?: number | string | null;
  ExchangeRate?: number | string | null;
}

interface SkyviaCreditMemoRow {
  Id?: string;
  RefNumber?: string;
  TxnDate?: string;
  CurrencyName?: string;
  ExchangeRate?: string | number | null;
}

const NUMBER_RE = /^[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$/;

function parsePositiveRate(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (!NUMBER_RE.test(text)) return null;
  const num = Number(text);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function buildTenantUri(baseUri: string, dbName: string): string {
  const [base, query] = baseUri.split('?');
  return `${base!.replace(/\/+$/, '')}/${dbName}${query ? `?${query}` : ''}`;
}

function parseArgs(argv: string[]): { apply: boolean; sourceId?: string } {
  let apply = false;
  let sourceId: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--apply') apply = true;
    else if (arg === '--dry-run') apply = false;
    else if (arg === '--source') {
      const next = argv[i + 1];
      if (!next) throw new Error('--source requiere un externalDbId');
      sourceId = next;
      i++;
    } else {
      throw new Error(`Argumento no reconocido: ${arg}`);
    }
  }
  return { apply, sourceId };
}

async function fetchUsdCreditMemoRates(
  endpoint: string,
  missingDocs: CreditMemoDoc[],
  token?: string
): Promise<Map<string, SkyviaCreditMemoRow>> {
  const headers = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    'Content-Type': 'application/json',
  };
  const byId = new Map<string, SkyviaCreditMemoRow>();

  const countsByYear = new Map<number, number>();
  for (const doc of missingDocs) {
    const year = doc.TxnDate ? new Date(doc.TxnDate).getUTCFullYear() : NaN;
    if (!Number.isFinite(year)) continue;
    countsByYear.set(year, (countsByYear.get(year) ?? 0) + 1);
  }
  const sortedYears = [...countsByYear.keys()].sort((a, b) => a - b);
  const ranges: Array<{ label: string; where: string }> = [];
  let bucketStart: number | undefined;
  let bucketEnd: number | undefined;
  let bucketCount = 0;

  // Group consecutive years up to 350 USD CreditMemos so each chunk stays below Skyvia's 500-row page ceiling.
  for (const year of sortedYears) {
    const count = countsByYear.get(year) ?? 0;
    if (bucketStart === undefined) {
      bucketStart = year;
      bucketEnd = year;
      bucketCount = count;
    } else if (bucketCount + count <= 350) {
      bucketEnd = year;
      bucketCount += count;
    } else {
      ranges.push({
        label: bucketStart === bucketEnd ? String(bucketStart) : `${bucketStart}-${bucketEnd}`,
        where: `TxnDate >= '${bucketStart}-01-01' AND TxnDate < '${bucketEnd! + 1}-01-01' AND CurrencyName = 'US Dollar'`,
      });
      bucketStart = year;
      bucketEnd = year;
      bucketCount = count;
    }
  }
  if (bucketStart !== undefined && bucketEnd !== undefined) {
    ranges.push({
      label: bucketStart === bucketEnd ? String(bucketStart) : `${bucketStart}-${bucketEnd}`,
      where: `TxnDate >= '${bucketStart}-01-01' AND TxnDate < '${bucketEnd + 1}-01-01' AND CurrencyName = 'US Dollar'`,
    });
  }

  for (const range of ranges) {
    let pageToken: string | undefined;
    let page = 0;
    do {
      page++;
      const body: { sql: string; pageSize: number; nextPageToken?: string } = {
        sql: `SELECT Id, RefNumber, TxnDate, CurrencyName, ExchangeRate FROM CreditMemo WHERE ${range.where}`,
        pageSize: 500,
        ...(pageToken ? { nextPageToken: pageToken } : {}),
      };
      const t0 = Date.now();
      const response = await axios.post<{
        data?: SkyviaCreditMemoRow[];
        nextPageToken?: string | null;
      }>(`${endpoint}/execute`, body, { timeout: 120_000, headers });
      const rows = Array.isArray(response.data?.data) ? response.data.data : [];
      const sizeBefore = byId.size;
      for (const row of rows) {
        if (row.Id != null && String(row.Id).trim() !== '') {
          byId.set(String(row.Id), row);
        }
      }
      const addedThisPage = byId.size - sizeBefore;
      pageToken = response.data?.nextPageToken ?? undefined;
      console.error(
        `[backfill] ${range.label} p${page}: ${rows.length} rows (+${addedThisPage} new) in ${Date.now() - t0}ms (total=${byId.size}, next=${Boolean(pageToken)})`
      );
      if (pageToken && addedThisPage === 0) {
        throw new Error(`Skyvia devolvió una página duplicada para ${range.label}; dividir el rango.`);
      }
    } while (pageToken);
  }

  return byId;
}

async function main(): Promise<void> {
  const { apply, sourceId } = parseArgs(process.argv.slice(2));
  const mongoUri = process.env.MONGO_URI;
  const tenantClusterUri = process.env.TENANT_CLUSTER_URI;
  if (!mongoUri || !tenantClusterUri) {
    throw new Error('MONGO_URI y TENANT_CLUSTER_URI son obligatorias');
  }

  const central = await mongoose.createConnection(mongoUri).asPromise();
  const tenantConnections = new Map<string, mongoose.Connection>();

  try {
    const centralDb = central.db;
    if (!centralDb) throw new Error('No se pudo abrir la base de datos central');

    const filter: Record<string, unknown> = { typeOfOrigin: 'quickbooks_desktop' };
    if (sourceId) {
      if (!mongoose.isValidObjectId(sourceId)) throw new Error(`ObjectId inválido: ${sourceId}`);
      filter._id = new mongoose.Types.ObjectId(sourceId);
    }

    const sources = await centralDb.collection<IExternalDb & Document>('externaldbs').find(filter).toArray();
    const companyIds = sources
      .map(source => source.companyId)
      .filter((id): id is mongoose.Types.ObjectId => id instanceof mongoose.Types.ObjectId);
    const companies = await centralDb
      .collection<CompanyRecord>('companies')
      .find({ _id: { $in: companyIds } }, { projection: { dataDbName: 1 } })
      .toArray();
    const companyDbNames = new Map(companies.map(c => [String(c._id), c.dataDbName]));

    const results: Record<string, unknown>[] = [];

    for (const source of sources) {
      const dbId = String(source._id);
      const table = (source.tables ?? []).find(t => t.name === 'CreditMemo') as ITable | undefined;
      if (!table) continue;

      const dbName = companyDbNames.get(String(source.companyId));
      if (!dbName) {
        results.push({ sourceId: dbId, name: source.name, skipped: 'missing dataDbName' });
        continue;
      }

      const reconciled = reconcileQuickBooksCurrencyParams(table);
      let paramsPersisted = false;
      if (apply && reconciled.added.length > 0) {
        await centralDb.collection('externaldbs').updateOne(
          { _id: source._id, 'tables.name': 'CreditMemo' },
          { $push: { 'tables.$.params': { $each: reconciled.added } } as never }
        );
        paramsPersisted = true;
      }

      let tenant = tenantConnections.get(dbName);
      if (!tenant) {
        tenant = await mongoose.createConnection(buildTenantUri(tenantClusterUri, dbName)).asPromise();
        tenantConnections.set(dbName, tenant);
      }

      const collectionName = `${sanitizeName('CreditMemo')}_${dbId}`;
      const col = tenant.db!.collection<CreditMemoDoc>(collectionName);
      const missingDocs = await col
        .find(
          {
            CurrencyName: { $regex: /dollar|usd/i },
            $or: [{ ExchangeRate: { $exists: false } }, { ExchangeRate: null }],
          },
          {
            projection: {
              Id: 1,
              RefNumber: 1,
              TxnDate: 1,
              CustomerName: 1,
              CurrencyName: 1,
              Subtotal: 1,
              TotalAmount: 1,
              ExchangeRate: 1,
            },
          }
        )
        .toArray();

      if (missingDocs.length === 0) {
        results.push({
          sourceId: dbId,
          name: source.name,
          collectionName,
          addedParams: reconciled.added.map(p => p.name),
          paramsPersisted,
          missingUsdBefore: 0,
          updated: 0,
          qbMissingOrInvalid: [],
          notFoundInQb: [],
        });
        continue;
      }

      const endpoint = decrypt(source.endpointUrl || '');
      const qbRows = await fetchUsdCreditMemoRates(endpoint, missingDocs, source.auth?.token);

      const ops: AnyBulkWriteOperation<CreditMemoDoc>[] = [];
      const qbMissingOrInvalid: Record<string, unknown>[] = [];
      const notFoundInQb: Record<string, unknown>[] = [];

      for (const doc of missingDocs) {
        const id = doc.Id != null ? String(doc.Id) : '';
        const qbRow = qbRows.get(id);
        if (!qbRow) {
          notFoundInQb.push({
            Id: id,
            RefNumber: doc.RefNumber,
            TxnDate: doc.TxnDate,
            CustomerName: doc.CustomerName,
            CurrencyName: doc.CurrencyName,
            Subtotal: doc.Subtotal,
            TotalAmount: doc.TotalAmount,
          });
          continue;
        }
        const rate = parsePositiveRate(qbRow.ExchangeRate);
        if (rate === null) {
          qbMissingOrInvalid.push({
            Id: id,
            RefNumber: doc.RefNumber,
            TxnDate: doc.TxnDate,
            CustomerName: doc.CustomerName,
            CurrencyName: doc.CurrencyName,
            Subtotal: doc.Subtotal,
            TotalAmount: doc.TotalAmount,
            qbExchangeRate: qbRow.ExchangeRate ?? null,
          });
          continue;
        }
        ops.push({
          updateOne: {
            filter: {
              Id: doc.Id,
              $or: [{ ExchangeRate: { $exists: false } }, { ExchangeRate: null }],
            },
            update: { $set: { ExchangeRate: rate } },
          },
        });
      }

      let modifiedCount = 0;
      if (apply && ops.length > 0) {
        const bulkRes = await col.bulkWrite(ops, { ordered: false });
        modifiedCount = bulkRes.modifiedCount;
      }

      results.push({
        sourceId: dbId,
        name: source.name,
        collectionName,
        mode: apply ? 'apply' : 'dry-run',
        addedParams: reconciled.added.map(p => p.name),
        paramsPersisted,
        missingUsdBefore: missingDocs.length,
        fetchedFromQb: qbRows.size,
        eligibleUpdates: ops.length,
        updated: modifiedCount,
        qbMissingOrInvalidCount: qbMissingOrInvalid.length,
        qbMissingOrInvalid,
        notFoundInQbCount: notFoundInQb.length,
        notFoundInQb,
      });
    }

    console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', results }, null, 2));
  } finally {
    await Promise.all([...tenantConnections.values()].map(conn => conn.close()));
    await central.close();
  }
}

main().catch(error => {
  console.error('[backfill-qb-creditmemo-exchange-rate] ERROR:', error instanceof Error ? error.message : String(error));
  process.exit(1);
});
