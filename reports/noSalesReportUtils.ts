import type { PipelineStage } from 'mongoose';
import type { ReportContext } from './reportTypes.js';
import { getReportDynamicModel } from './reportModelUtils.js';
import DynamicModelRegistry from '../utils/dynamicModelRegistry.js';
import { buildItemReferenceReadStages, executeItemReferenceAggregate } from '../services/itemTypeReadService.js';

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

/** Suma las lineas de un articulo por documento antes de elegir su ultima actividad. */
export async function queryItemDocumentActivity(
  context: ReportContext,
  documentTableName: string,
  lineTableName: string,
  documentIdField: string,
  startDate: Date,
  endExclusive: Date,
  sales: boolean
): Promise<ItemDocumentActivity[]> {
  const documentTable = context.externalDb.tables.find(table => table.name === documentTableName);
  const lineTable = context.externalDb.tables.find(table => table.name === lineTableName);
  if (!documentTable || !lineTable) return [];
  const model = getReportDynamicModel(context.externalDb, context.tenantConnection, lineTable);
  const collection = DynamicModelRegistry.getInstance().getCollectionName(
    documentTableName, String(context.externalDb._id)
  );
  const itemStages = buildItemReferenceReadStages(
    context.externalDb,
    lineTable,
    context.companySettings && { configured: true, settings: context.companySettings }
  );
  const pipeline: PipelineStage[] = itemStages.length ? [
    { $lookup: { from: collection, localField: documentIdField, foreignField: 'Id', as: 'document' } },
    { $unwind: '$document' },
    { $match: { 'document.TxnDate': { $lt: endExclusive } } },
    ...itemStages,
    {
      $group: {
        _id: { documentId: `$${documentIdField}`, itemId: '$ItemId', itemName: '$ItemName' },
        quantity: { $sum: { $convert: { input: '$Quantity', to: 'double', onError: null, onNull: null } } },
        invalidQuantity: { $max: { $eq: [{ $convert: { input: '$Quantity', to: 'double', onError: null, onNull: null } }, null] } },
        documentDate: { $first: '$document.TxnDate' },
      },
    },
    { $sort: { documentDate: -1, '_id.documentId': -1 } },
    {
      $group: {
        _id: { itemId: '$_id.itemId', itemName: '$_id.itemName' },
        soldInPeriod: { $max: sales ? { $gte: ['$documentDate', startDate] } : false },
        lastDate: { $first: '$documentDate' },
        lastQuantity: { $first: { $cond: ['$invalidQuantity', null, '$quantity'] } },
      },
    },
  ] : [
    {
      $group: {
        _id: { documentId: `$${documentIdField}`, itemId: '$ItemId', itemName: '$ItemName' },
        quantity: { $sum: { $convert: { input: '$Quantity', to: 'double', onError: null, onNull: null } } },
        invalidQuantity: { $max: { $eq: [{ $convert: { input: '$Quantity', to: 'double', onError: null, onNull: null } }, null] } },
      },
    },
    {
      $group: {
        _id: '$_id.documentId',
        items: { $push: { itemId: '$_id.itemId', itemName: '$_id.itemName', quantity: '$quantity', invalidQuantity: '$invalidQuantity' } },
      },
    },
    { $lookup: { from: collection, localField: '_id', foreignField: 'Id', as: 'document' } },
    { $unwind: '$document' },
    { $match: { 'document.TxnDate': { $lt: endExclusive } } },
    { $unwind: '$items' },
    { $sort: { 'document.TxnDate': -1, 'document.Id': -1 } },
    {
      $group: {
        _id: { itemId: '$items.itemId', itemName: '$items.itemName' },
        soldInPeriod: { $max: sales ? { $gte: ['$document.TxnDate', startDate] } : false },
        lastDate: { $first: '$document.TxnDate' },
        lastQuantity: { $first: { $cond: ['$items.invalidQuantity', null, '$items.quantity'] } },
      },
    },
  ];
  return executeItemReferenceAggregate<ItemDocumentActivity>(model, pipeline, context.lang);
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
