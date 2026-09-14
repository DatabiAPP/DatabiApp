import type { IExternalDb, InvoiceReportRow, ReportFilters } from '@ikxvxn/databi-sharedtypes';
import DynamicModelRegistry from '../../utils/dynamicModelRegistry.js';
import { assertOrThrow } from '../../utils/errorHandlerUtils.js';
import { getServerTexts } from '../../i18n/index.js';
import { getTableOrThrow } from '../../services/externalDbService.js';
import type { ReportStrategy } from '../reportTypes.js';
import { parseReportDate } from '../dateUtils.js';

type InvoiceReportFilters = ReportFilters & Record<string, unknown>;

const invoiceReportStrategy: ReportStrategy<InvoiceReportFilters, InvoiceReportRow> = {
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
    const t = getServerTexts(lang);
    const startDate = parseReportDate(filters.startDate, 'startDate', lang);
    const endDate = parseReportDate(filters.endDate, 'endDate', lang);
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

    const startDate = parseReportDate(filters.startDate, 'startDate', context.lang);
    const endDate = parseReportDate(filters.endDate, 'endDate', context.lang);
    const endExclusive = new Date(endDate);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);

    const match = {
      TxnDate: { $gte: startDate, $lt: endExclusive },
    };

    const data = await invoiceModel
      .aggregate<InvoiceReportRow>([
        { $match: match },
        {
          $group: {
            _id: '$CustomerName',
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
            customerName: { $ifNull: ['$_id', 'Sin cliente'] },
            subtotal: 1,
            iva: 1,
            total: { $add: ['$subtotal', '$iva'] },
          },
        },
        { $sort: { customerName: 1 } },
      ])
      .exec();

    return { report: this.definition.key, filters, data };
  },
};

export default invoiceReportStrategy;
