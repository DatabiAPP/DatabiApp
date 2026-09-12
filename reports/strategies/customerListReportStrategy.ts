import type { IExternalDb } from '@ikxvxn/databi-sharedtypes';
import DynamicModelRegistry from '../../utils/dynamicModelRegistry.js';
import { assertOrThrow } from '../../utils/errorHandlerUtils.js';
import { getServerTexts } from '../../i18n/index.js';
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
      const numberExpression = (field: string) => ({
        $convert: { input: `$${field}`, to: 'double', onError: 0, onNull: 0 },
      });

      const data = await model
        .aggregate<CustomerListReportRow>([
          {
            $project: {
              _id: 0,
              alias: { $ifNull: ['$alias', null] },
              name: { $ifNull: ['$FullName', null] },
              contact: { $ifNull: ['$contact', null] },
              phone: { $ifNull: ['$Phone', null] },
              email: { $ifNull: ['$Email', null] },
              balance: numberExpression('Balance'),
              creditLimit: numberExpression('CreditLimit'),
            },
          },
          {
            $set: {
              available: { $subtract: ['$creditLimit', '$balance'] },
            },
          },
          { $sort: { name: 1, alias: 1 } },
        ])
        .exec();

      return { report: this.definition.key, filters, data };
    },
  };

export default customerListReportStrategy;
