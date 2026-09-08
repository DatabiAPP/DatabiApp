import type { IExternalDb } from '@ikxvxn/databi-sharedtypes';
import DynamicModelRegistry from '../../utils/dynamicModelRegistry.js';
import { assertOrThrow } from '../../utils/errorHandlerUtils.js';
import { getServerTexts } from '../../i18n/index.js';
import { getTableOrThrow } from '../../services/externalDbService.js';
import type { ReportStrategy } from '../reportTypes.js';

export interface TotalBillingReportFilters extends Record<string, unknown> {
  startDate: string;
  endDate: string;
}

export interface TotalBillingReportRow {
  date: Date;
  number: string;
  customer: string;
  subtotal: number;
  iva: number;
  total: number;
}

function parseDate(value: unknown, fieldName: string, lang?: string): Date {
  const t = getServerTexts(lang);
  assertOrThrow(
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value),
    400,
    t.REPORT_DATE_FORMAT(fieldName)
  );
  const date = new Date(`${value}T00:00:00.000Z`);
  assertOrThrow(!Number.isNaN(date.getTime()), 400, t.REPORT_DATE_INVALID(fieldName));
  return date;
}

const totalBillingReportStrategy: ReportStrategy<TotalBillingReportFilters, TotalBillingReportRow> =
  {
    definition: {
      key: 'total-billing',
      label: 'Facturación total',
      filters: [
        { key: 'startDate', type: 'date', required: true },
        { key: 'endDate', type: 'date', required: true },
      ],
    },

    validateFilters(filters, lang) {
      const t = getServerTexts(lang);
      const startDate = parseDate(filters.startDate, 'startDate', lang);
      const endDate = parseDate(filters.endDate, 'endDate', lang);
      assertOrThrow(startDate <= endDate, 400, t.REPORT_DATE_RANGE_INVALID);

      return {
        startDate: filters.startDate as string,
        endDate: filters.endDate as string,
      };
    },

    async execute(filters, context) {
      const table = getTableOrThrow(context.externalDb, 'Invoice', context.lang);
      const collectionName = DynamicModelRegistry.getInstance().getCollectionName(
        'Invoice',
        String((context.externalDb as IExternalDb)._id)
      );
      const invoiceModel = DynamicModelRegistry.getInstance().getDynamicModel(
        context.tenantConnection,
        collectionName,
        table.params
      );

      const startDate = parseDate(filters.startDate, 'startDate', context.lang);
      const endDate = parseDate(filters.endDate, 'endDate', context.lang);
      const endExclusive = new Date(endDate);
      endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);

      const subtotalExpression = {
        $convert: { input: '$Subtotal', to: 'double', onError: 0, onNull: 0 },
      };
      const ivaExpression = {
        $multiply: [
          subtotalExpression,
          {
            $divide: [
              { $convert: { input: '$SalesTaxPercentage', to: 'double', onError: 0, onNull: 0 } },
              100,
            ],
          },
        ],
      };
      const data = await invoiceModel
        .aggregate<TotalBillingReportRow>([
          { $match: { TxnDate: { $gte: startDate, $lt: endExclusive } } },
          {
            $project: {
              _id: 0,
              date: '$TxnDate',
              number: { $ifNull: ['$RefNumber', 'Sin número'] },
              customer: { $ifNull: ['$CustomerName', 'Sin cliente'] },
              subtotal: subtotalExpression,
              iva: ivaExpression,
              total: { $add: [subtotalExpression, ivaExpression] },
            },
          },
          { $sort: { date: 1, number: 1 } },
        ])
        .exec();

      return { report: this.definition.key, filters, data };
    },
  };

export default totalBillingReportStrategy;
