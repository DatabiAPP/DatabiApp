import { getEffectiveCompanyAdvancedSettings } from './companyAdvancedSettingsService.js';
import type { Model, PipelineStage } from 'mongoose';
import { defaultTablesByExternalDb, itemTypes } from '@ikxvxn/databi-sharedtypes';
import DynamicModelRegistry from '../utils/dynamicModelRegistry.js';
import { resolveOriginKey } from '../utils/modelUtils.js';
import { getServerTexts } from '../i18n/index.js';
import { AppError } from '../utils/appError.js';

type EffectiveItemSettings = {
  configured: boolean;
  settings: { enabledItemTypes: readonly string[] };
};

export function hasItemReference(
  externalDb: { typeOfOrigin?: unknown },
  table: { name: string; params?: readonly { name: string }[] }
): boolean {
  const origin = resolveOriginKey(String(externalDb.typeOfOrigin));
  if (origin === undefined || String(externalDb.typeOfOrigin) !== 'quickbooks_desktop' || table.name === 'Items') {
    return false;
  }
  const fields = defaultTablesByExternalDb[origin]?.find(candidate => candidate.table === table.name)?.fields;
  return (fields ?? table.params ?? []).some(field => field.name === 'ItemId' || field.name === 'ItemName');
}

export function buildEnabledItemTypeFilter(effective?: EffectiveItemSettings): Record<string, unknown> {
  return effective?.configured ? { ItemType: { $in: effective.settings.enabledItemTypes } } : {};
}

export async function getItemTypeReadFilter(
  externalDb: { companyId?: unknown; typeOfOrigin?: unknown },
  tableName: string
): Promise<Record<string, unknown>> {
  if (String(externalDb.typeOfOrigin) !== 'quickbooks_desktop' || tableName !== 'Items') return {};
  return buildEnabledItemTypeFilter(await getEffectiveCompanyAdvancedSettings(String(externalDb.companyId)));
}

export async function getItemReferenceReadStages(
  externalDb: { _id?: unknown; companyId?: unknown; typeOfOrigin?: unknown },
  table: { name: string; params?: readonly { name: string }[] }
): Promise<PipelineStage.FacetPipelineStage[]> {
  if (!hasItemReference(externalDb, table)) return [];
  const effective = await getEffectiveCompanyAdvancedSettings(String(externalDb.companyId));
  return buildItemReferenceReadStages(externalDb, table, effective);
}

const unresolvedReferenceMarker = '__DATABI_UNRESOLVED_ITEM_REFERENCE__';

export async function executeItemReferenceAggregate<T>(
  model: Model<Record<string, unknown>>,
  pipeline: PipelineStage[],
  lang?: string
): Promise<T[]> {
  try {
    return await model.aggregate<T>(pipeline).exec();
  } catch (error) {
    if (
      error instanceof Error &&
      'code' in error && error.code === 241 &&
      error.message.includes(unresolvedReferenceMarker)
    ) {
      throw new AppError(getServerTexts(lang).ERR_ITEM_REFERENCE_UNRESOLVED, 422, {
        code: 'ITEM_REFERENCE_UNRESOLVED',
        cause: error,
      });
    }
    throw error;
  }
}

export function buildItemReferenceReadStages(
  externalDb: { _id?: unknown; typeOfOrigin?: unknown },
  table: { name: string; params?: readonly { name: string }[] },
  effective?: EffectiveItemSettings
): PipelineStage.FacetPipelineStage[] {
  if (
    !hasItemReference(externalDb, table) ||
    !effective?.configured ||
    itemTypes.every(type => effective.settings.enabledItemTypes.includes(type))
  ) return [];
  const collection = DynamicModelRegistry.getInstance().getCollectionName('Items', String(externalDb._id));
  return [
    { $lookup: {
      from: collection,
      let: { itemId: '$ItemId', itemName: '$ItemName' },
      pipeline: [
        { $match: { $expr: { $cond: [
          { $ne: [{ $ifNull: ['$$itemId', ''] }, ''] },
          { $eq: ['$Id', '$$itemId'] },
          { $and: [{ $ne: [{ $ifNull: ['$$itemName', ''] }, ''] }, { $eq: ['$Name', '$$itemName'] }] },
        ] } } },
        { $project: { ItemType: 1 } },
      ],
      as: '__databiReferencedItems',
    } },
    { $set: { __databiReferenceGuard: { $cond: [
      { $and: [
        { $or: [
          { $ne: [{ $ifNull: ['$ItemId', ''] }, ''] },
          { $ne: [{ $ifNull: ['$ItemName', ''] }, ''] },
        ] },
        { $or: [
          { $ne: [{ $size: '$__databiReferencedItems' }, 1] },
          { $not: [{ $in: [
            { $ifNull: [{ $arrayElemAt: ['$__databiReferencedItems.ItemType', 0] }, null] },
            itemTypes,
          ] }] },
        ] },
      ] },
      { $convert: { input: { $concat: [
        unresolvedReferenceMarker,
        { $toString: { $ifNull: ['$ItemId', '$ItemName'] } },
      ] }, to: 'int' } },
      { $cond: [
        { $eq: [{ $size: '$__databiReferencedItems' }, 0] },
        1,
        { $cond: [
          { $in: [
            { $ifNull: [{ $arrayElemAt: ['$__databiReferencedItems.ItemType', 0] }, null] },
            effective.settings.enabledItemTypes,
          ] },
          1,
          0,
        ] },
      ] },
    ] } } },
    { $match: { __databiReferenceGuard: 1 } },
    { $unset: ['__databiReferencedItems', '__databiReferenceGuard'] },
  ];
}
