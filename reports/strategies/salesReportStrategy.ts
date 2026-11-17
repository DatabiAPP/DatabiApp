import type { ReportStrategy } from '../reportTypes.js';
import { parseReportDate, validateDateRangeFilters } from '../dateUtils.js';
import { normalizeCurrency } from '../currency.js';
import { queryNetSalesTotals } from '../../services/indicatorQueryService.js';
import {
  indicatorExpressions,
  billingDocuments,
  billingReportKeys,
  reportColumnKeys,
  sumReportField,
  type DatedReportFilters,
  type SalesReportRow,
} from '@ikxvxn/databi-sharedtypes';
import { getServerTexts } from '../../i18n/index.js';
import { queryReportAvailableYears } from '../reportModelUtils.js';
import {
  compileAggregateLogicalRule,
  getAggregateRuleOperands,
} from '../../utils/logicalRuleCompiler.js';
import { quickBooksDesktopBillingSourceFields } from '../origins/quickbooksDesktop/sourceFields.js';
import { buildQuickBooksHomeCurrencyValuation } from '../origins/quickbooksDesktop/homeCurrency.js';
export type SalesReportFilters = DatedReportFilters;
export type { SalesReportRow } from '@ikxvxn/databi-sharedtypes';

const labels = getServerTexts().REPORT_COLUMN_LABELS;
const documents = Object.values(billingDocuments);

/** Ventas netas de todas las fuentes autorizadas: facturas + recibos - notas, separadas por moneda. */
const salesReportStrategy: ReportStrategy<SalesReportFilters, SalesReportRow> = {
  definition: {
    key: billingReportKeys.sales,
    name: billingReportKeys.sales,
    endpoint: '/reports/sales/run',
    requiredSourceTable: billingDocuments.invoice.tableName,
    requiredSourceTables: documents.map(document => document.tableName),
    parameterTables: documents.map(document => document.tableName),
    columns: [
      { key: reportColumnKeys.date, label: labels[reportColumnKeys.date], type: 'date' },
      {
        key: billingDocuments.invoice.amountField,
        label: labels[billingDocuments.invoice.amountField],
        type: 'number',
        logicalExpression: sumReportField(
          billingDocuments.invoice.tableName,
          billingDocuments.invoice.amountField
        ),
      },
      {
        key: billingDocuments.salesReceipt.amountField,
        label: labels[billingDocuments.salesReceipt.amountField],
        type: 'number',
        logicalExpression: sumReportField(
          billingDocuments.salesReceipt.tableName,
          billingDocuments.salesReceipt.amountField
        ),
      },
      {
        key: billingDocuments.creditMemo.amountField,
        label: labels[billingDocuments.creditMemo.amountField],
        type: 'number',
        logicalExpression: sumReportField(
          billingDocuments.creditMemo.tableName,
          billingDocuments.creditMemo.amountField
        ),
      },
      {
        key: reportColumnKeys.netSales,
        label: labels[reportColumnKeys.netSales],
        type: 'number',
        logicalExpression: indicatorExpressions.netSales,
      },
    ],
    filters: [
      { key: 'startDate', type: 'date', required: true },
      { key: 'endDate', type: 'date', required: true },
    ],
  },

  /** Valida el intervalo inclusive usando las reglas comunes de fechas. */
  validateFilters(filters, lang) {
    return validateDateRangeFilters(filters, lang);
  },

  /** Busca anos con datos solo en las tablas referenciadas por el Composite. */
  getAvailableComparisonYears(filters, context) {
    const tables = [
      ...new Set(
        getAggregateRuleOperands(compileAggregateLogicalRule(indicatorExpressions.netSales)).map(
          operand => operand.tableName
        )
      ),
    ];
    return queryReportAvailableYears(
      context.externalDbs,
      context.tenantConnection,
      tables,
      filters,
      quickBooksDesktopBillingSourceFields,
      context.lang
    );
  },

  /** Ejecuta el AST compartido en MongoDB; no replica aritmetica ni convierte monedas. */
  async execute(filters, context) {
    const startDate = parseReportDate(filters.startDate, 'startDate', context.lang);
    const endDate = parseReportDate(filters.endDate, 'endDate', context.lang);
    const endExclusive = new Date(endDate);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);

    const totals = await queryNetSalesTotals(
      context.externalDbs,
      context.tenantConnection,
      startDate,
      endExclusive,
      quickBooksDesktopBillingSourceFields,
      buildQuickBooksHomeCurrencyValuation,
      context.lang
    );
    const data = Object.entries(totals).map(([currency, total]) => ({
      date: startDate,
      ...total,
      currency: normalizeCurrency(currency, context.lang),
    }));

    return { report: this.definition.key, filters, data };
  },
};

export default salesReportStrategy;
