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
  sumReportHomeCurrencyRows,
} from '@ikxvxn/databi-sharedtypes';
import { getServerTexts } from '../../i18n/index.js';
import { getTableOrThrow } from '../reportTableUtils.js';
import type { ReportStrategy } from '../reportTypes.js';
import { parseReportDate, validateDateRangeFilters } from '../dateUtils.js';
import {
  getReportDynamicModel,
  loadCustomerConsolidationMap,
  loadCustomerHierarchy,
  loadReportLogicalRules,
  normalizeCustomerLookup,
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
import { getCompanyCurrencyForSource } from '../currency.js';
/** Agrupa facturas de la fuente seleccionada por cliente y moneda. Expande reglas configuradas
 * y suma SalesTaxTotal real en vez de recalcular un porcentaje; MongoDB hace el calculo. */
type InvoiceReportFilters = ReportFilters & Record<string, unknown>;
type CurrencyInvoiceReportRow = Omit<InvoiceReportRow, 'subtotal' | 'iva' | 'total'> & {
  subtotal: number | null;
  iva: number | null;
  total: number | null;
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
      context.lang,
      context.companySettings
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
    const companyCurrency = getCompanyCurrencyForSource(
      context.companySettings,
      String(context.externalDb._id)
    );
    const [customerConsolidation, hierarchy] = await Promise.all([
      loadCustomerConsolidationMap(context.externalDb, context.tenantConnection),
      loadCustomerHierarchy(context.externalDb, context.tenantConnection),
    ]);

    const data = await invoiceModel
      .aggregate<CurrencyInvoiceReportRow>([
        { $match: match },
        ...buildQuickBooksHomeCurrencyFields(
          'Invoice',
          { subtotal: subtotalExpression, iva: taxExpression, total: totalExpression },
          context.lang,
          undefined,
          {},
          companyCurrency
        ).map(fields => ({ $addFields: fields })),
        ...(companyCurrency ? [{ $match: { _reportCurrencyAllowed: true } }] : []),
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
            _homeCurrency: buildHomeCurrencyProjection(
              ['subtotal', 'iva', 'total'],
              companyCurrency?.settings.baseCurrency
            ),
          },
        },
        { $sort: { customerName: 1 } },
      ])
      .exec();

    const rows = data.map(row => ({
      ...row,
      consolidatedCustomer: context.companySettings?.consolidatedCustomer === false
        ? null
        : resolveCustomerConsolidation(
            customerConsolidation,
            row.customerId,
            // Un ID distinto no debe heredar la agrupación de otro cliente con el mismo nombre.
            context.companySettings?.consolidatedCustomer === true && normalizeCustomerLookup(row.customerId)
              ? undefined
              : row.customerName
          ),
      _homeCurrency: normalizeReportHomeCurrencyValues(row._homeCurrency),
    }));
    const consolidated = new Map<string, CurrencyInvoiceReportRow>();
    const result: CurrencyInvoiceReportRow[] = [];
    for (const row of rows) {
      if (context.companySettings?.consolidatedCustomer !== true || !row.consolidatedCustomer) {
        result.push(row);
        continue;
      }
      const key = JSON.stringify([row.consolidatedCustomer, row.currency]);
      const existing = consolidated.get(key);
      if (!existing) {
        const group = { ...row, customerId: null, customerName: row.consolidatedCustomer, customerFamilyGrouped: true };
        consolidated.set(key, group);
        result.push(group);
        continue;
      }
      existing.subtotal = existing.subtotal === null || row.subtotal === null
        ? null : existing.subtotal + row.subtotal;
      existing.iva = existing.iva === null || row.iva === null ? null : existing.iva + row.iva;
      existing.total = existing.total === null || row.total === null ? null : existing.total + row.total;
      existing._homeCurrency = sumReportHomeCurrencyRows([existing, row])!;
    }
    result.sort((a, b) => hierarchy.compare(a.customerId, b.customerId) ||
      a.customerName.localeCompare(b.customerName));
    return { report: this.definition.key, filters, data: result.map(row => ({
      ...row,
      ...(row.customerId ? {
        customerHierarchy: hierarchy.label(row.customerId, context.lang),
        ...hierarchy.fields(row.customerId, String(context.externalDb._id)),
      } : {}),
    })) };
  },
};

export default invoiceReportStrategy;
