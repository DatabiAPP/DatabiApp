import type {
  InvoiceReportRow,
  ReportFilters,
  ReportHomeCurrencyValues,
} from '@ikxvxn/databi-sharedtypes';
import {
  billingDocuments,
  billingSourceFields,
  billingReportKeys,
  reportColumnKeys,
} from '@ikxvxn/databi-sharedtypes';
import { getServerTexts } from '../../i18n/index.js';
import { getTableOrThrow } from '../reportTableUtils.js';
import type { ReportStrategy } from '../reportTypes.js';
import { parseReportDate, validateDateRangeFilters } from '../dateUtils.js';
import {
  getReportDynamicModel,
  loadCustomerConsolidationMap,
  loadReportLogicalRules,
  queryReportAvailableYears,
  resolveCustomerConsolidation,
} from '../reportModelUtils.js';
import { compileCalculatedField } from '../../utils/logicalRuleCompiler.js';
import { quickBooksDesktopBillingSourceFields } from '../origins/quickbooksDesktop/sourceFields.js';
import {
  buildQuickBooksHomeCurrencyFields,
  quickBooksAmountCompilation,
} from '../origins/quickbooksDesktop/homeCurrency.js';
import {
  buildHomeCurrencyGroupFields,
  buildHomeCurrencyProjection,
  normalizeReportHomeCurrencyValues,
} from '../homeCurrency.js';
/** Agrupa facturas de la fuente seleccionada por cliente y moneda. Expande reglas configuradas
 * y suma SalesTaxTotal real en vez de recalcular un porcentaje; MongoDB hace el calculo. */
type InvoiceReportFilters = ReportFilters & Record<string, unknown>;
type CurrencyInvoiceReportRow = InvoiceReportRow & {
  customerId: string | null;
  currency: string;
  consolidatedCustomer: string | null;
  _homeCurrency: ReportHomeCurrencyValues;
};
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
      quickBooksDesktopBillingSourceFields,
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
        ...quickBooksAmountCompilation,
      });

    const startDate = parseReportDate(filters.startDate, 'startDate', context.lang);
    const endDate = parseReportDate(filters.endDate, 'endDate', context.lang);
    const endExclusive = new Date(endDate);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);

    const match = {
      [billingSourceFields.date]: { $gte: startDate, $lt: endExclusive },
    };
    const subtotalExpression = compileField(billingSourceFields.subtotal);
    const taxExpression = compileField(billingSourceFields.tax);
    const totalExpression = compileField(invoice.amountField);
    const customerConsolidation = await loadCustomerConsolidationMap(
      context.externalDb,
      context.tenantConnection
    );

    const data = await invoiceModel
      .aggregate<CurrencyInvoiceReportRow>([
        { $match: match },
        ...buildQuickBooksHomeCurrencyFields(
          'Invoice',
          { subtotal: subtotalExpression, iva: taxExpression, total: totalExpression },
          context.lang
        ).map(fields => ({ $addFields: fields })),
        {
          $group: {
            _id: {
              customerId: '$CustomerId',
              customerName: `$${billingSourceFields.customer}`,
              currency: '$_reportCurrency',
            },
            subtotal: {
              $sum: subtotalExpression,
            },
            iva: {
              $sum: taxExpression,
            },
            total: { $sum: totalExpression },
            ...buildHomeCurrencyGroupFields(['subtotal', 'iva', 'total']),
          },
        },
        {
          $project: {
            _id: 0,
            customerName: {
              $ifNull: ['$_id.customerName', getServerTexts(context.lang).REPORT_NO_CUSTOMER],
            },
            customerId: { $ifNull: ['$_id.customerId', null] },
            currency: '$_id.currency',
            subtotal: {
              $convert: { input: '$subtotal', to: 'double', onError: null, onNull: null },
            },
            iva: { $convert: { input: '$iva', to: 'double', onError: null, onNull: null } },
            total: { $convert: { input: '$total', to: 'double', onError: null, onNull: null } },
            _homeCurrency: buildHomeCurrencyProjection(['subtotal', 'iva', 'total']),
          },
        },
        { $sort: { customerName: 1 } },
      ])
      .exec();

    return {
      report: this.definition.key,
      filters,
      data: data.map(row => ({
        ...row,
        consolidatedCustomer: resolveCustomerConsolidation(
          customerConsolidation,
          row.customerId,
          row.customerName
        ),
        _homeCurrency: normalizeReportHomeCurrencyValues(row._homeCurrency),
      })),
    };
  },
};

export default invoiceReportStrategy;
