import { itemTypes } from '@ikxvxn/databi-sharedtypes';
import { AppError } from '../utils/appError.js';
import { getServerTexts } from '../i18n/index.js';
import { hasItemReference } from '../services/itemTypeReadService.js';
import { resolveOriginKey } from '../utils/modelUtils.js';
import type { ReportContext } from './reportTypes.js';
import { getReportDynamicModel } from './reportModelUtils.js';

const VALID_ITEM_TYPES = new Set<string>(itemTypes);
const INDEXED_IN_LOOKUP_THRESHOLD = 2000;

export const activeAnalysisMatch = {
  $expr: {
    $let: {
      vars: {
        active: {
          $toLower: {
            $replaceAll: {
              input: { $trim: { input: { $convert: { input: '$activeAnalysis', to: 'string', onError: '__invalid__', onNull: '' } } } },
              find: 'Í',
              replacement: 'í',
            },
          },
        },
      },
      in: {
        $cond: [
          { $eq: ['$$active', ''] },
          { $eq: ['$IsActive', true] },
          { $in: ['$$active', ['activo', 'si', 'sí']] },
        ],
      },
    },
  },
};

export interface ItemDocumentActivity {
  _id: { itemId?: string; itemName?: string };
  soldInPeriod: boolean;
  lastDate: Date | null;
  lastQuantity: number | null;
}

export interface ItemReferenceLookup {
  byId: Map<unknown, unknown[]>;
  byName: Map<unknown, unknown[]>;
  enabledItemTypes: ReadonlySet<string>;
}

function isNonEmptyRef(value: unknown): boolean {
  return value !== null && value !== undefined && value !== '';
}

function shouldEnforceItemReferenceFilter(context: ReportContext): boolean {
  const origin = resolveOriginKey(String(context.externalDb.typeOfOrigin));
  if (origin === undefined || String(context.externalDb.typeOfOrigin) !== 'quickbooks_desktop') {
    return false;
  }
  const settings = context.companySettings;
  if (!settings) return false;
  return !itemTypes.every(type => settings.enabledItemTypes.includes(type));
}

/**
 * Loads the compact `Items` reference lookup once per report execution so line
 * tables (`InvoiceLineItem`, `SalesReceiptLineItem`, `BillLineItem`) validate
 * `ItemId`/`ItemName` and enforce `enabledItemTypes` in O(1) without per-line
 * `$expr` `$lookup` scans.
 */
export async function loadItemReferenceLookup(
  context: ReportContext
): Promise<ItemReferenceLookup | null> {
  if (!shouldEnforceItemReferenceFilter(context)) return null;
  const itemTable = context.externalDb.tables.find(table => table.name === 'Items');
  const itemModel = itemTable
    ? getReportDynamicModel(context.externalDb, context.tenantConnection, itemTable)
    : null;
  const rows = itemModel
    ? await itemModel.collection
        .find({}, { projection: { _id: 0, Id: 1, Name: 1, ItemType: 1 } })
        .toArray()
    : [];

  const byId = new Map<unknown, unknown[]>();
  const byName = new Map<unknown, unknown[]>();
  for (const row of rows) {
    if (isNonEmptyRef(row.Id)) {
      const bucket = byId.get(row.Id);
      if (bucket) bucket.push(row.ItemType);
      else byId.set(row.Id, [row.ItemType]);
    }
    if (isNonEmptyRef(row.Name)) {
      const bucket = byName.get(row.Name);
      if (bucket) bucket.push(row.ItemType);
      else byName.set(row.Name, [row.ItemType]);
    }
  }
  return {
    byId,
    byName,
    enabledItemTypes: new Set(context.companySettings!.enabledItemTypes),
  };
}

function isLineReferenceAllowed(
  itemId: unknown,
  itemName: unknown,
  lookup: ItemReferenceLookup,
  lang?: string
): boolean {
  const hasId = isNonEmptyRef(itemId);
  const hasName = isNonEmptyRef(itemName);
  if (!hasId && !hasName) return true;
  const matchedTypes = hasId ? lookup.byId.get(itemId) ?? [] : lookup.byName.get(itemName) ?? [];
  const resolvedType = matchedTypes.length === 1 ? matchedTypes[0] : null;
  if (matchedTypes.length !== 1 || typeof resolvedType !== 'string' || !VALID_ITEM_TYPES.has(resolvedType)) {
    throw new AppError(getServerTexts(lang).ERR_ITEM_REFERENCE_UNRESOLVED, 422, {
      code: 'ITEM_REFERENCE_UNRESOLVED',
    });
  }
  return lookup.enabledItemTypes.has(resolvedType);
}

function compareDocumentIdDesc(left: unknown, right: unknown): number {
  if (left === right) return 0;
  if (left === null || left === undefined) return 1;
  if (right === null || right === undefined) return -1;
  if (typeof left === 'number' && typeof right === 'number') return right - left;
  const leftStr = String(left);
  const rightStr = String(right);
  return leftStr > rightStr ? -1 : leftStr < rightStr ? 1 : 0;
}

/** Suma las lineas de un articulo por documento antes de elegir su ultima actividad. */
export async function queryItemDocumentActivity(
  context: ReportContext,
  documentTableName: string,
  lineTableName: string,
  documentIdField: string,
  startDate: Date,
  endExclusive: Date,
  sales: boolean,
  sharedItemLookup?: ItemReferenceLookup | null
): Promise<ItemDocumentActivity[]> {
  const documentTable = context.externalDb.tables.find(table => table.name === documentTableName);
  const lineTable = context.externalDb.tables.find(table => table.name === lineTableName);
  if (!documentTable || !lineTable) return [];

  const documentModel = getReportDynamicModel(context.externalDb, context.tenantConnection, documentTable);
  const lineModel = getReportDynamicModel(context.externalDb, context.tenantConnection, lineTable);
  const itemLookup = sharedItemLookup !== undefined
    ? sharedItemLookup
    : await loadItemReferenceLookup(context);

  const docRows = await documentModel.collection
    .find(
      { TxnDate: { $lt: endExclusive } },
      { projection: { _id: 0, Id: 1, TxnDate: 1 } }
    )
    .toArray();
  if (!docRows.length) return [];

  const docDateById = new Map<unknown, Date>();
  for (const doc of docRows) {
    if (doc.Id === undefined || doc.Id === null) continue;
    const txnDate = doc.TxnDate instanceof Date ? doc.TxnDate : doc.TxnDate ? new Date(doc.TxnDate) : null;
    if (!txnDate || Number.isNaN(txnDate.getTime())) continue;
    docDateById.set(doc.Id, txnDate);
  }
  if (!docDateById.size) return [];

  const matchStage =
    docDateById.size <= INDEXED_IN_LOOKUP_THRESHOLD
      ? [{ $match: { [documentIdField]: { $in: [...docDateById.keys()] } } }]
      : [];
  const groupedLines = await lineModel
    .aggregate<{
      _id: { documentId: unknown; itemId?: string; itemName?: string };
      quantity: number | null;
      invalidQuantity: boolean;
    }>([
      ...matchStage,
      {
        $group: {
          _id: { documentId: `$${documentIdField}`, itemId: '$ItemId', itemName: '$ItemName' },
          quantity: { $sum: { $convert: { input: '$Quantity', to: 'double', onError: null, onNull: null } } },
          invalidQuantity: { $max: { $eq: [{ $convert: { input: '$Quantity', to: 'double', onError: null, onNull: null } }, null] } },
        },
      },
    ])
    .exec();

  const bestByItem = new Map<
    string,
    {
      _id: { itemId?: string; itemName?: string };
      soldInPeriod: boolean;
      lastDate: Date;
      lastDocumentId: unknown;
      lastQuantity: number | null;
    }
  >();

  const enforceLineItems = Boolean(itemLookup && hasItemReference(context.externalDb, lineTable));
  for (const line of groupedLines) {
    const documentDate = docDateById.get(line._id.documentId);
    // Filter by document date before item reference validation so future-dated documents never throw 422.
    if (!documentDate) continue;
    if (enforceLineItems && !isLineReferenceAllowed(line._id.itemId, line._id.itemName, itemLookup!, context.lang)) {
      continue;
    }

    const key = JSON.stringify([line._id.itemId ?? null, line._id.itemName ?? null]);
    const inPeriod = sales && documentDate >= startDate;
    const quantity = line.invalidQuantity ? null : line.quantity;
    const existing = bestByItem.get(key);
    if (!existing) {
      bestByItem.set(key, {
        _id: { itemId: line._id.itemId, itemName: line._id.itemName },
        soldInPeriod: inPeriod,
        lastDate: documentDate,
        lastDocumentId: line._id.documentId,
        lastQuantity: quantity,
      });
      continue;
    }
    if (inPeriod) existing.soldInPeriod = true;
    const timeDiff = documentDate.getTime() - existing.lastDate.getTime();
    if (timeDiff > 0 || (timeDiff === 0 && compareDocumentIdDesc(line._id.documentId, existing.lastDocumentId) < 0)) {
      existing.lastDate = documentDate;
      existing.lastDocumentId = line._id.documentId;
      existing.lastQuantity = quantity;
    }
  }

  return [...bestByItem.values()].map(({ _id, soldInPeriod, lastDate, lastQuantity }) => ({
    _id,
    soldInPeriod,
    lastDate,
    lastQuantity,
  }));
}

export function getLatestItemActivity(
  activities: ItemDocumentActivity[]
): Map<string, ItemDocumentActivity> {
  const result = new Map<string, ItemDocumentActivity>();
  for (const activity of activities) {
    for (const key of new Set([activity._id.itemId, activity._id.itemName])) {
      if (!key) continue;
      const previous = result.get(key);
      const latest = !previous || (activity.lastDate && (!previous.lastDate || activity.lastDate > previous.lastDate))
        ? activity : previous;
      result.set(key, { ...latest, soldInPeriod: activity.soldInPeriod || Boolean(previous?.soldInPeriod) });
    }
  }
  return result;
}
