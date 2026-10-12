import type { InvoiceReportRow, ReportFilters } from '@ikxvxn/databi-sharedtypes';
import {
  billingDocuments,
  billingSourceFields,
  billingReportKeys,
  reportColumnKeys,
} from '@ikxvxn/databi-sharedtypes';
import { getServerTexts } from '../../i18n/index.js';
import { getTableOrThrow } from '../../services/externalDbService.js';
import type { ReportStrategy } from '../reportTypes.js';
import { parseReportDate, validateDateRangeFilters } from '../dateUtils.js';
import {
  getReportDynamicModel,
  loadReportLogicalRules,
  queryReportAvailableYears,
} from '../reportModelUtils.js';
import { buildCurrencyNormalizationExpression } from '../currency.js';
import { compileCalculatedField } from '../../utils/logicalRuleCompiler.js';
/** Agrupa facturas de la fuente seleccionada por cliente y moneda. Expande reglas configuradas
 * y suma SalesTaxTotal real en vez de recalcular un porcentaje; MongoDB hace el calculo. */
type InvoiceReportFilters = ReportFilters & Record<string, unknown>;
type CurrencyInvoiceReportRow = InvoiceReportRow & { currency: string };
const labels = getServerTexts().REPORT_COLUMN_LABELS;
const invoice = billingDocuments.invoice;

const invoiceReportStrategy: ReportStrategy<InvoiceReportFilters, CurrencyInvoiceReportRow> = {
  definition: {
    key: billingReportKeys.invoices,
    name: billingReportKeys.invoices,
    endpoint: '/reports/invoices/run',
    requiredSourceTable: invoice.tableName,
    columns: [
      { key: reportColumnKeys.customerName, label: labels[reportColumnKeys.customerName] },
      { key: reportColumnKeys.subtotal, label: labels[reportColumnKeys.subtotal], type: 'number' },
      { key: reportColumnKeys.tax, label: labels[reportColumnKeys.tax], type: 'number' },
      { key: reportColumnKeys.total, label: labels[reportColumnKeys.total], type: 'number' },
    ],
    filters: [
      { key: 'startDate', type: 'date', required: true },
      { key: 'endDate', type: 'date', required: true },
    ],
  },

  /** Comprueba fechas y orden del intervalo con la validacion comun. */
  validateFilters(filters, lang) {
    return validateDateRangeFilters(filters, lang);
  },

  /** Busca anos solo en la fuente seleccionada, conservando el alcance de este reporte. */
  getAvailableComparisonYears(filters, context) {
    return queryReportAvailableYears(
      [context.externalDb],
      context.tenantConnection,
      [invoice.tableName],
      filters,
      context.lang
    );
  },

  /** Resuelve reglas y agrupa en MongoDB; propaga fallos de configuracion, formula o acceso. */
  async execute(filters, context) {
    const table = getTableOrThrow(context.externalDb, invoice.tableName, context.lang);
    const invoiceModel = getReportDynamicModel(context.externalDb, context.tenantConnection, table);
    const rules = (await loadReportLogicalRules([context.externalDb], [invoice.tableName]))
      .get(String(context.externalDb._id))!
      .get(invoice.tableName)!;
    const compileField = (field: string) =>
      compileCalculatedField(field, rules, {
        databaseId: String(context.externalDb._id),
        tableName: invoice.tableName,
      });

    const startDate = parseReportDate(filters.startDate, 'startDate', context.lang);
    const endDate = parseReportDate(filters.endDate, 'endDate', context.lang);
    const endExclusive = new Date(endDate);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);

    const match = {
      [billingSourceFields.date]: { $gte: startDate, $lt: endExclusive },
    };

    const data = await invoiceModel
      .aggregate<CurrencyInvoiceReportRow>([
        { $match: match },
        {
          $group: {
            _id: {
              customerName: `$${billingSourceFields.customer}`,
              currency: buildCurrencyNormalizationExpression(
                {
                  $ifNull: [
                    `$${billingSourceFields.currencyName}`,
                    `$${billingSourceFields.currencyId}`,
                  ],
                },
                context.lang
              ),
            },
            subtotal: {
              $sum: compileField(billingSourceFields.subtotal),
            },
            iva: {
              $sum: compileField(billingSourceFields.tax),
            },
            total: { $sum: compileField(invoice.amountField) },
          },
        },
        {
          $project: {
            _id: 0,
            customerName: {
              $ifNull: ['$_id.customerName', getServerTexts(context.lang).REPORT_NO_CUSTOMER],
            },
            currency: '$_id.currency',
            subtotal: 1,
            iva: 1,
            total: 1,
          },
        },
        { $sort: { customerName: 1 } },
      ])
      .exec();

    return { report: this.definition.key, filters, data };
  },
};

export default invoiceReportStrategy;
