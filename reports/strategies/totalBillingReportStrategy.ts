import { getTableOrThrow } from '../../services/externalDbService.js';
import type { ReportStrategy } from '../reportTypes.js';
import { parseReportDate, validateDateRangeFilters } from '../dateUtils.js';
import { getReportDynamicModel } from '../reportModelUtils.js';
import { normalizeCurrency } from '../currency.js';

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
  currency: string;
}

const totalBillingReportStrategy: ReportStrategy<TotalBillingReportFilters, TotalBillingReportRow> =
  {
    definition: {
      key: 'total-billing',
      name: 'total-billing',
      endpoint: '/reports/total-billing/run',
      requiredSourceTable: 'Invoice',
      parameterTables: ['Invoice'],
      columns: [
        { key: 'date', label: 'Date', type: 'date' },
        { key: 'number', label: 'Number' },
        { key: 'customer', label: 'Customer' },
        { key: 'subtotal', label: 'Subtotal', type: 'number' },
        { key: 'iva', label: 'VAT', type: 'number' },
        { key: 'total', label: 'Total', type: 'number' },
      ],
      filters: [
        { key: 'startDate', type: 'date', required: true },
        { key: 'endDate', type: 'date', required: true },
      ],
    },

    validateFilters(filters, lang) {
      return validateDateRangeFilters(filters, lang);
    },

    async execute(filters, context) {
      const table = getTableOrThrow(context.externalDb, 'Invoice', context.lang);
      const invoiceModel = getReportDynamicModel(
        context.externalDb,
        context.tenantConnection,
        table
      );

      const startDate = parseReportDate(filters.startDate, 'startDate', context.lang);
      const endDate = parseReportDate(filters.endDate, 'endDate', context.lang);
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
              currency: { $ifNull: ['$CurrencyName', '$CurrencyId'] },
              subtotal: subtotalExpression,
              iva: ivaExpression,
              total: { $add: [subtotalExpression, ivaExpression] },
            },
          },
          { $sort: { date: 1, number: 1 } },
        ])
        .exec();

      data.forEach(row => {
        row.currency = normalizeCurrency(row.currency, context.lang);
      });

      return { report: this.definition.key, filters, data };
    },
  };

export default totalBillingReportStrategy;
