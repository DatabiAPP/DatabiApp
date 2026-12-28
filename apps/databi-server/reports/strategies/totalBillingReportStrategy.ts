import type { ReportStrategy } from '../reportTypes.js';
import { parseReportDate, validateDateRangeFilters } from '../dateUtils.js';
import { normalizeCurrency } from '../currency.js';
import { queryBillingTotals } from '../../services/indicatorQueryService.js';
import {
  indicatorExpressions,
  billingDocuments,
  billingReportKeys,
  reportColumnKeys,
  sumReportField,
  type DatedReportFilters,
  type TotalBillingReportRow,
} from '@ikxvxn/databi-sharedtypes';
import { getServerTexts } from '../../i18n/index.js';
import { queryReportAvailableYears } from '../reportModelUtils.js';
import {
  compileAggregateLogicalRule,
  getAggregateRuleOperands,
} from '../../utils/logicalRuleCompiler.js';
import { quickBooksDesktopBillingSourceFields } from '../origins/quickbooksDesktop/sourceFields.js';
import { buildQuickBooksHomeCurrencyValuation } from '../origins/quickbooksDesktop/homeCurrency.js';
export type TotalBillingReportFilters = DatedReportFilters;
export type { TotalBillingReportRow } from '@ikxvxn/databi-sharedtypes';
const labels = getServerTexts().REPORT_COLUMN_LABELS;
const documents = [billingDocuments.invoice, billingDocuments.creditMemo];

/** Facturacion de todas las fuentes: facturas - notas por moneda. El AST unico sustituye
 * aritmetica duplicada y permite reutilizar reglas persistidas sin sumar monedas distintas. */
const totalBillingReportStrategy: ReportStrategy<TotalBillingReportFilters, TotalBillingReportRow> =
  {
    sourceScope: 'companyOriginSources',
    definition: {
      key: billingReportKeys.billing,
      name: billingReportKeys.billing,
      endpoint: '/reports/total-billing/run',
      requiredSourceTable: billingDocuments.invoice.tableName,
      requiredSourceTables: documents.map(document => document.tableName),
      parameterTables: documents.map(document => document.tableName),
      columns: [
        { key: reportColumnKeys.date, label: labels[reportColumnKeys.date], type: 'date' },
        { key: reportColumnKeys.number, label: labels[reportColumnKeys.number] },
        { key: reportColumnKeys.customer, label: labels[reportColumnKeys.customer] },
        {
          key: reportColumnKeys.subtotal,
          label: labels[billingDocuments.invoice.amountField],
          type: 'number',
          logicalExpression: sumReportField(
            billingDocuments.invoice.tableName,
            billingDocuments.invoice.amountField
          ),
        },
        {
          key: reportColumnKeys.tax,
          label: labels[billingDocuments.creditMemo.amountField],
          type: 'number',
          logicalExpression: sumReportField(
            billingDocuments.creditMemo.tableName,
            billingDocuments.creditMemo.amountField
          ),
        },
        {
          key: reportColumnKeys.total,
          label: labels[reportColumnKeys.total],
          type: 'number',
          logicalExpression: indicatorExpressions.billing,
        },
      ],
      filters: [
        { key: 'startDate', type: 'date', required: true },
        { key: 'endDate', type: 'date', required: true },
      ],
    },

    /** Valida fechas antes de acceder a las fuentes. */
    validateFilters(filters, lang) {
      return validateDateRangeFilters(filters, lang);
    },

    /** Descubre anos con datos sin ejecutar los diez reportes historicos. */
    getAvailableComparisonYears(filters, context) {
      const tables = [
        ...new Set(
          getAggregateRuleOperands(compileAggregateLogicalRule(indicatorExpressions.billing)).map(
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
        context.lang,
        context.companySettings
      );
    },

    /** Ejecuta los operandos del periodo y devuelve una fila por moneda, sin conversiones. */
    async execute(filters, context) {
      const startDate = parseReportDate(filters.startDate, 'startDate', context.lang);
      const endDate = parseReportDate(filters.endDate, 'endDate', context.lang);
      const endExclusive = new Date(endDate);
      endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);

      const totals = await queryBillingTotals(
        context.externalDbs,
        context.tenantConnection,
        startDate,
        endExclusive,
        quickBooksDesktopBillingSourceFields,
        buildQuickBooksHomeCurrencyValuation,
        context.lang,
        context.companySettings
      );
      const data = Object.entries(totals).map(([currency, total]) => {
        const { _homeCurrency, ...values } = total;
        const homeCurrency = {
          ..._homeCurrency,
          values: {
            subtotal: _homeCurrency.values.invoiceBilling ?? null,
            iva: _homeCurrency.values.creditMemoBilling ?? null,
            total: _homeCurrency.values.totalBilling ?? null,
          },
          ...(_homeCurrency.reasons
            ? {
                reasons: {
                  ...(_homeCurrency.reasons.invoiceBilling
                    ? { subtotal: _homeCurrency.reasons.invoiceBilling }
                    : {}),
                  ...(_homeCurrency.reasons.creditMemoBilling
                    ? { iva: _homeCurrency.reasons.creditMemoBilling }
                    : {}),
                  ...(_homeCurrency.reasons.totalBilling
                    ? { total: _homeCurrency.reasons.totalBilling }
                    : {}),
                },
              }
            : {}),
        };
        return {
          date: startDate,
          number: getServerTexts(context.lang).REPORT_GROUP_TOTAL,
          customer: getServerTexts(context.lang).REPORT_ALL_CUSTOMERS,
          subtotal: values.invoiceBilling,
          iva: values.creditMemoBilling,
          total: values.totalBilling,
          currency: normalizeCurrency(currency, context.lang),
          _homeCurrency: homeCurrency,
        };
      });

      return { report: this.definition.key, filters, data };
    },
  };

export default totalBillingReportStrategy;
