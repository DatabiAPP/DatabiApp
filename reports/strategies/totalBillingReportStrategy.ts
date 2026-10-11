import type { ReportStrategy } from '../reportTypes.js';
import { parseReportDate, validateDateRangeFilters } from '../dateUtils.js';
import { normalizeCurrency } from '../currency.js';
import { queryBillingTotals } from '../../services/indicatorQueryService.js';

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
      requiredSourceTables: ['Invoice', 'CreditMemo'],
      parameterTables: ['Invoice', 'CreditMemo'],
      columns: [
        { key: 'date', label: 'Date', type: 'date' },
        { key: 'number', label: 'Number' },
        { key: 'customer', label: 'Customer' },
        { key: 'subtotal', label: 'Invoice billing', type: 'number' },
        { key: 'iva', label: 'Credit memos', type: 'number' },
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
      const startDate = parseReportDate(filters.startDate, 'startDate', context.lang);
      const endDate = parseReportDate(filters.endDate, 'endDate', context.lang);
      const endExclusive = new Date(endDate);
      endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);

      const totals = await queryBillingTotals(
        context.externalDbs,
        context.tenantConnection,
        startDate,
        endExclusive,
        context.lang
      );
      const data = Object.entries(totals).map(([currency, total]) => ({
        date: startDate,
        number: 'TOTAL',
        customer: 'Todos',
        subtotal: total.invoiceBilling,
        iva: total.creditMemoBilling,
        total: total.totalBilling,
        currency: normalizeCurrency(currency, context.lang),
      }));

      return { report: this.definition.key, filters, data };
    },
  };

export default totalBillingReportStrategy;
