import type { InvoiceReportRow, ReportFilters } from '@ikxvxn/databi-sharedtypes';
import { getTableOrThrow } from '../../services/externalDbService.js';
import type { ReportStrategy } from '../reportTypes.js';
import { parseReportDate, validateDateRangeFilters } from '../dateUtils.js';
import { getReportDynamicModel } from '../reportModelUtils.js';
import { normalizeCurrency } from '../currency.js';

type InvoiceReportFilters = ReportFilters & Record<string, unknown>;
type CurrencyInvoiceReportRow = InvoiceReportRow & { currency: string };

const invoiceReportStrategy: ReportStrategy<InvoiceReportFilters, CurrencyInvoiceReportRow> = {
  definition: {
    key: 'invoices',
    name: 'invoices',
    endpoint: '/reports/invoices/run',
    requiredSourceTable: 'Invoice',
    columns: [
      { key: 'customerName', label: 'Customer' },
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
    const invoiceModel = getReportDynamicModel(context.externalDb, context.tenantConnection, table);

    const startDate = parseReportDate(filters.startDate, 'startDate', context.lang);
    const endDate = parseReportDate(filters.endDate, 'endDate', context.lang);
    const endExclusive = new Date(endDate);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);

    const match = {
      TxnDate: { $gte: startDate, $lt: endExclusive },
    };

    const data = await invoiceModel
      .aggregate<CurrencyInvoiceReportRow>([
        { $match: match },
        {
          $group: {
            _id: {
              customerName: '$CustomerName',
              currency: { $ifNull: ['$CurrencyName', '$CurrencyId'] },
            },
            subtotal: {
              $sum: { $convert: { input: '$Subtotal', to: 'double', onError: 0, onNull: 0 } },
            },
            iva: {
              $sum: {
                $multiply: [
                  { $convert: { input: '$Subtotal', to: 'double', onError: 0, onNull: 0 } },
                  {
                    $divide: [
                      {
                        $convert: {
                          input: '$SalesTaxPercentage',
                          to: 'double',
                          onError: 0,
                          onNull: 0,
                        },
                      },
                      100,
                    ],
                  },
                ],
              },
            },
          },
        },
        {
          $project: {
            _id: 0,
            customerName: { $ifNull: ['$_id.customerName', 'Sin cliente'] },
            currency: '$_id.currency',
            subtotal: 1,
            iva: 1,
            total: { $add: ['$subtotal', '$iva'] },
          },
        },
        { $sort: { customerName: 1 } },
      ])
      .exec();

    data.forEach(row => {
      row.currency = normalizeCurrency(row.currency, context.lang);
    });

    return { report: this.definition.key, filters, data };
  },
};

export default invoiceReportStrategy;
