import { getReportableParamNames, type IExternalDb } from '@ikxvxn/databi-sharedtypes';
import DynamicModelRegistry from '../../utils/dynamicModelRegistry.js';
import { assertOrThrow } from '../../utils/errorHandlerUtils.js';
import { getServerTexts } from '../../i18n/index.js';
import { resolveOriginKey } from '../../utils/modelUtils.js';
import type mongoose from 'mongoose';
import type { ReportStrategy } from '../reportTypes.js';

export type CustomerListReportFilters = Record<string, unknown>;

export interface CustomerListReportRow {
  alias: string | null;
  name: string | null;
  contact: string | null;
  phone: string | null;
  email: string | null;
  balance: number;
  creditLimit: number;
  available: number;
  groupValue?: string;
  rowType?: 'detail' | 'subtotal';
}

function getParamValueExpression(parameterName: string) {
  return `$${parameterName}`;
}

function addGroupSubtotals(
  rows: CustomerListReportRow[],
  labels: { total: string; emptyGroup: string }
): CustomerListReportRow[] {
  const groupedRows: CustomerListReportRow[] = [];
  let currentGroup: string | undefined;
  let balance = 0;
  let creditLimit = 0;

  const appendSubtotal = () => {
    if (currentGroup === undefined) return;
    groupedRows.push({
      groupValue: currentGroup,
      alias: `${labels.total} ${currentGroup}`,
      name: null,
      contact: null,
      phone: null,
      email: null,
      balance,
      creditLimit,
      available: creditLimit - balance,
      rowType: 'subtotal',
    });
  };

  for (const row of rows) {
    const rowGroup = row.groupValue ?? labels.emptyGroup;
    if (currentGroup !== undefined && rowGroup !== currentGroup) {
      appendSubtotal();
      balance = 0;
      creditLimit = 0;
    }
    currentGroup = rowGroup;
    balance += row.balance;
    creditLimit += row.creditLimit;
    groupedRows.push({ ...row, rowType: 'detail' });
  }

  appendSubtotal();
  return groupedRows;
}

function getDynamicModel(
  externalDb: IExternalDb,
  tenantConnection: mongoose.Connection,
  table: NonNullable<IExternalDb['tables']>[number]
) {
  const collectionName = DynamicModelRegistry.getInstance().getCollectionName(
    table.name,
    String(externalDb._id)
  );
  return DynamicModelRegistry.getInstance().getDynamicModel(
    tenantConnection,
    collectionName,
    table.params
  );
}

const customerListReportStrategy: ReportStrategy<CustomerListReportFilters, CustomerListReportRow> =
  {
    definition: {
      key: 'customer-list',
      name: 'customer-list',
      endpoint: '/reports/customer-list/run',
      requiredSourceTable: 'Customer',
      parameterTables: ['Customer'],
      columns: [
        { key: 'groupValue', label: 'Grupo' },
        { key: 'alias', label: 'Alias' },
        { key: 'name', label: 'Name' },
        { key: 'contact', label: 'Contact' },
        { key: 'phone', label: 'Phone' },
        { key: 'email', label: 'Email' },
        { key: 'balance', label: 'Balance', type: 'number' },
        { key: 'creditLimit', label: 'Credit limit', type: 'number' },
        { key: 'available', label: 'Disponible', type: 'number' },
      ],
      filters: [],
    },

    validateFilters(filters) {
      return { ...filters };
    },

    async execute(filters, context) {
      const t = getServerTexts(context.lang);
      const customerTable = context.externalDb.tables.find(table => table.name === 'Customer');
      assertOrThrow(customerTable, 404, t.REPORT_CUSTOMER_TABLE_NOT_FOUND);

      const model = getDynamicModel(context.externalDb, context.tenantConnection, customerTable);
      const reportableParams = getReportableParamNames(
        resolveOriginKey(context.externalDb.typeOfOrigin),
        'Customer'
      );
      const groupBy = typeof filters.groupBy === 'string' ? filters.groupBy : undefined;
      const filterBy =
        filters.filterBy && typeof filters.filterBy === 'object'
          ? (filters.filterBy as Record<string, unknown>)
          : undefined;

      assertOrThrow(
        !groupBy || reportableParams.has(groupBy),
        400,
        t.REPORT_GROUP_PARAMETER_UNAVAILABLE
      );
      if (filterBy) {
        for (const parameterName of Object.keys(filterBy)) {
          assertOrThrow(
            reportableParams.has(parameterName),
            400,
            t.REPORT_FILTER_PARAMETER_UNAVAILABLE
          );
        }
      }

      const match = filterBy
        ? Object.fromEntries(
            Object.entries(filterBy).map(([parameterName, value]) => [
              parameterName,
              { $eq: value },
            ])
          )
        : undefined;
      const numberExpression = (field: string) => ({
        $convert: { input: `$${field}`, to: 'double', onError: 0, onNull: 0 },
      });

      const pipeline = [] as Record<string, unknown>[];
      if (match) pipeline.push({ $match: match });
      pipeline.push({
        $project: {
          _id: 0,
          groupValue: groupBy
            ? { $ifNull: [getParamValueExpression(groupBy), t.REPORT_GROUP_EMPTY_VALUE] }
            : null,
          alias: { $ifNull: ['$alias', null] },
          name: { $ifNull: ['$FullName', null] },
          contact: { $ifNull: ['$contact', null] },
          phone: { $ifNull: ['$Phone', null] },
          email: { $ifNull: ['$Email', null] },
          balance: numberExpression('Balance'),
          creditLimit: numberExpression('CreditLimit'),
        },
      });
      pipeline.push({ $set: { available: { $subtract: ['$creditLimit', '$balance'] } } });

      if (groupBy) {
        pipeline.push({ $sort: { groupValue: 1, name: 1, alias: 1 } });
      } else {
        pipeline.push({ $sort: { name: 1, alias: 1 } });
      }

      const detailRows = await model
        .aggregate<CustomerListReportRow>(pipeline as unknown as mongoose.PipelineStage[])
        .exec();
      const data = groupBy
        ? addGroupSubtotals(detailRows, {
            total: t.REPORT_GROUP_TOTAL,
            emptyGroup: t.REPORT_GROUP_EMPTY_VALUE,
          })
        : detailRows;

      return { report: this.definition.key, filters, data };
    },
  };

export default customerListReportStrategy;
