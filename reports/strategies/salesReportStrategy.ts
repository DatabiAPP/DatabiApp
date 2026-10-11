import type { ReportStrategy } from '../reportTypes.js';
import { parseReportDate, validateDateRangeFilters } from '../dateUtils.js';
import { normalizeCurrency } from '../currency.js';
import { queryNetSalesTotals } from '../../services/indicatorQueryService.js';

export interface SalesReportFilters extends Record<string, unknown> {
  startDate: string;
  endDate: string;
}

export interface SalesReportRow {
  date: Date;
  invoiceBilling: number;
  salesReceiptBilling: number;
  creditMemoBilling: number;
  netSales: number;
  currency: string;
}

const salesReportStrategy: ReportStrategy<SalesReportFilters, SalesReportRow> = {
  definition: {
    key: 'sales',
    name: 'sales',
    endpoint: '/reports/sales/run',
    requiredSourceTable: 'Invoice',
    requiredSourceTables: ['Invoice', 'SalesReceipt', 'CreditMemo'],
    parameterTables: ['Invoice', 'SalesReceipt', 'CreditMemo'],
    columns: [
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'invoiceBilling', label: 'Invoices', type: 'number' },
      { key: 'salesReceiptBilling', label: 'Sales receipts', type: 'number' },
      { key: 'creditMemoBilling', label: 'Credit memos', type: 'number' },
      { key: 'netSales', label: 'Net sales', type: 'number' },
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

    const totals = await queryNetSalesTotals(
      context.externalDbs,
      context.tenantConnection,
      startDate,
      endExclusive,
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
