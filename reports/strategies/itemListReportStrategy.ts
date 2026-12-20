import { assertOrThrow } from '../../utils/errorHandlerUtils.js';
import { getServerTexts } from '../../i18n/index.js';
import { defaultTablesByExternalDb } from '@ikxvxn/databi-sharedtypes';
import { resolveOriginKey } from '../../utils/modelUtils.js';
import VirtualParamModel from '../../models/virtualParamModel.js';
import { getCalculatedLogicalRules } from '../../utils/logicalRuleMetadata.js';
import { buildLogicalRuleSetStage } from '../../utils/logicalRuleCompiler.js';
import type { ReportStrategy } from '../reportTypes.js';
import { getReportDynamicModel } from '../reportModelUtils.js';
import { buildEnabledItemTypeFilter } from '../../services/itemTypeReadService.js';

export type ItemListReportFilters = Record<string, unknown>;

export interface ItemListReportRow {
  Id: string | null;
  IsActive: boolean | null;
  code: string | null;
  salesDescription: string | null;
  availableQuantity: number | null;
  price: number | null;
  suggestedPrice: number | null;
  totalQuantity: number | null;
  iva: string | null;
  [key: string]: unknown;
}

const itemListReportStrategy: ReportStrategy<ItemListReportFilters, ItemListReportRow> = {
  definition: {
    key: 'item-list',
    name: 'item-list',
    endpoint: '/reports/item-list/run',
    requiredSourceTable: 'Items',
    parameterTables: ['Items'],
    viewFeatures: { totals: false, pivot: false, ranking: false },
    columns: [
      { key: 'Id', label: 'Item ID', defaultVisible: true },
      { key: 'code', label: 'Code', defaultVisible: true },
      { key: 'salesDescription', label: 'Description', defaultVisible: true },
      { key: 'price', label: 'Price', type: 'number', format: 'currency', defaultVisible: true },
      { key: 'availableQuantity', label: 'Available quantity', type: 'number', format: 'number', defaultVisible: true },
      { key: 'IsActive', label: 'Active', type: 'boolean', defaultVisible: true },
      { key: 'suggestedPrice', label: 'Public price', type: 'number', format: 'currency', defaultVisible: true },
      { key: 'totalQuantity', label: 'Total quantity', type: 'number', format: 'number', defaultVisible: true },
      { key: 'iva', label: 'VAT', type: 'string' },
    ],
    filters: [],
  },

  validateFilters(filters) {
    return { ...filters };
  },

  async execute(filters, context) {
    const t = getServerTexts(context.lang);
    const itemTable = context.externalDb.tables.find(table => table.name === 'Items');
    assertOrThrow(itemTable, 404, t.REPORT_ITEM_TABLE_NOT_FOUND);

    const model = getReportDynamicModel(context.externalDb, context.tenantConnection, itemTable);
    const itemFilter = buildEnabledItemTypeFilter(
      context.companySettings && { configured: true, settings: context.companySettings }
    );
    const origin = resolveOriginKey(context.externalDb.typeOfOrigin);
    const schema = origin === undefined
      ? undefined
      : defaultTablesByExternalDb[origin]?.find(table => table.table === 'Items');
    const fields = schema?.fields ?? [];
    const physicalNames = new Set(fields.map(field => field.name));
    const configurationNames = new Set(
      (itemTable.params ?? []).filter(parameter => parameter.configurationParam).map(parameter => parameter.name)
    );
    const virtualParams = await VirtualParamModel.find({
      externalDbId: String(context.externalDb._id),
      tableName: 'Items',
      status: { $ne: 'deleting' },
    }).select('name parameterType populationMethod expression').lean().exec();
    const parameterNames = new Set([
      ...(schema?.defaultParams ?? []).flatMap(parameter => parameter.name ? [parameter.name] : []),
      ...(itemTable.params ?? [])
        .filter(parameter => !parameter.configurationParam && !physicalNames.has(parameter.name))
        .map(parameter => parameter.name),
      ...virtualParams.map(parameter => parameter.name)
        .filter(name => !physicalNames.has(name) && !configurationNames.has(name)),
    ]);
    const sourceProjection = Object.fromEntries([
      ...fields.filter(field => !field.configurationParam).map(field => field.name),
      ...parameterNames,
    ].map(name => [name, { $ifNull: [`$${name}`, null] }]));

    const calculatedStage = buildLogicalRuleSetStage(
      getCalculatedLogicalRules(context.externalDb.typeOfOrigin, 'Items', virtualParams),
      { databaseId: String(context.externalDb._id), tableName: 'Items' }
    );
    const data = await model
      .aggregate<ItemListReportRow>([
        ...(Object.keys(itemFilter).length ? [{ $match: itemFilter }] : []),
        ...(calculatedStage ? [calculatedStage] : []),
        {
          $project: {
            _id: 0,
            ...sourceProjection,
            code: { $ifNull: ['$Name', null] },
            salesDescription: { $ifNull: ['$SalesDesc', null] },
            availableQuantity: { $ifNull: ['$QuantityOnHand', null] },
            price: { $ifNull: ['$SalesPrice', null] },
            suggestedPrice: { $ifNull: ['$publicPrice', null] },
            iva: { $ifNull: ['$SalesTaxCodeName', null] },
          },
        },
        { $sort: { code: 1 } },
      ])
      .exec();

    return { report: this.definition.key, filters, data };
  },
};

export default itemListReportStrategy;
