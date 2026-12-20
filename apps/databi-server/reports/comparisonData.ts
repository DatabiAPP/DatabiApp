import type {
  ReportComparisonPeriod,
  ReportComparisonResult,
  ServerReportDefinition,
} from './reportTypes.js';
import { hasCurrencyRows, sumNumericValuesByCurrency } from './currency.js';
import { evaluateComparisonMetrics, type ComparisonMetricDefinition } from './comparisonMetrics.js';
import { isNumericParameterType, type ReportHomeCurrencyValues } from '@ikxvxn/databi-sharedtypes';

type ReportRow = Record<string, unknown>;

function toNumber(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function sumNumericValues(rows: ReportRow[], numericKeys: string[]): ReportRow {
  const totals: ReportRow = {};
  for (const row of rows) {
    if (row.rowType === 'subtotal') continue;
    for (const numericKey of numericKeys) {
      totals[numericKey] = toNumber(totals[numericKey]) + toNumber(row[numericKey]);
    }
  }
  return totals;
}

function isNumericColumn(column: { type?: string }): boolean {
  return isNumericParameterType(column.type ?? '');
}

function getRowKey(row: ReportRow, definition: ServerReportDefinition): string {
  const values = (definition.columns ?? [])
    .filter(column => !isNumericColumn(column))
    .map(column => [column.key, row[column.key] ?? null]);
  if (row.currency !== undefined && !values.some(([key]) => key === 'currency')) {
    values.push(['currency', row.currency]);
  }
  return JSON.stringify(values);
}

function getRowLabel(row: ReportRow, definition: ServerReportDefinition): string {
  const values = (definition.columns ?? [])
    .filter(column => !isNumericColumn(column) && column.key !== 'currency')
    .map(column => String(row[column.key] ?? '').trim())
    .filter(Boolean);
  return values.join(' | ') || 'Sin identificar';
}

function buildMetricComparison(
  row: ReportRow,
  previousRow: ReportRow,
  numericColumns: Array<{ key: string }>
): ReportRow {
  const result: ReportRow = {};
  numericColumns.forEach(column => {
    const currentKey = `current_${column.key}`;
    const previousKey = `previous_${column.key}`;
    const metrics: ComparisonMetricDefinition[] = [
      {
        key: `change_${column.key}`,
        currentKey,
        comparedKey: previousKey,
        formula: 'difference',
      },
      {
        key: `changePercent_${column.key}`,
        currentKey,
        comparedKey: previousKey,
        formula: 'percentageChange',
      },
    ];
    result[currentKey] = toNumber(row[column.key]);
    result[previousKey] = toNumber(previousRow[column.key]);
    Object.assign(result, evaluateComparisonMetrics(metrics, result));
  });
  return result;
}

function buildHomeCurrencyComparison(
  row: ReportRow | undefined,
  previousRow: ReportRow | undefined,
  numericColumns: Array<{ key: string }>
): ReportHomeCurrencyValues | undefined {
  const currentHome = row?._homeCurrency as ReportHomeCurrencyValues | undefined;
  const previousHome = previousRow?._homeCurrency as ReportHomeCurrencyValues | undefined;
  if (!currentHome && !previousHome) return undefined;

  const currency = currentHome?.currency ?? previousHome?.currency ?? '';
  const values: Record<string, string | null> = {};
  const reasons: NonNullable<ReportHomeCurrencyValues['reasons']> = {};
  numericColumns.forEach(({ key }) => {
    for (const [prefix, sourceRow, metadata] of [
      ['current', row, currentHome],
      ['previous', previousRow, previousHome],
    ] as const) {
      const targetKey = `${prefix}_${key}`;
      if (!sourceRow) {
        // Ausencia de documentos en un periodo no equivale a documentos sin conversion.
        values[targetKey] = '0';
        continue;
      }
      const value = metadata?.values[key];
      values[targetKey] = metadata?.currency === currency && typeof value === 'string' ? value : null;
      const reason = metadata?.reasons?.[key];
      if (metadata?.currency !== currency) reasons[targetKey] = 'unsupported';
      else if (value === null || value === undefined) reasons[targetKey] = reason ?? 'missing-data';
      else if (reason) reasons[targetKey] = reason;
    }
  });
  return {
    currency,
    values,
    ...(Object.keys(reasons).length ? { reasons } : {}),
  };
}

function buildRowComparisons(
  currentRows: ReportRow[],
  previousRows: ReportRow[],
  definition: ServerReportDefinition,
  numericColumns: Array<{ key: string; format?: string }>
): ReportRow[] {
  const currentByKey = new Map<string, ReportRow[]>();
  const previousByKey = new Map<string, ReportRow[]>();
  currentRows
    .filter(row => row.rowType !== 'subtotal')
    .forEach(row => {
      const key = getRowKey(row, definition);
      currentByKey.set(key, [...(currentByKey.get(key) ?? []), row]);
    });
  previousRows
    .filter(row => row.rowType !== 'subtotal')
    .forEach(row => {
      const key = getRowKey(row, definition);
      previousByKey.set(key, [...(previousByKey.get(key) ?? []), row]);
    });

  const keys = new Set([...currentByKey.keys(), ...previousByKey.keys()]);
  return [...keys].flatMap(key => {
    const current = currentByKey.get(key) ?? [];
    const previous = previousByKey.get(key) ?? [];
    const length = Math.max(current.length, previous.length);
    return Array.from({ length }, (_, index) => {
      const currentRow = current[index] ?? {};
      const previousRow = previous[index] ?? {};
      const sourceRow = current[index] ?? previous[index] ?? {};
      const homeCurrency = buildHomeCurrencyComparison(
        current[index],
        previous[index],
        numericColumns.filter(column => column.format !== 'percent')
      );
      return {
        comparisonType: 'row',
        comparisonLabel: getRowLabel(sourceRow, definition),
        filterValues: sourceRow,
        ...(sourceRow.currency !== undefined ? { currency: sourceRow.currency } : {}),
        ...(homeCurrency ? { _homeCurrency: homeCurrency } : {}),
        ...buildMetricComparison(currentRow, previousRow, numericColumns),
      };
    });
  });
}

export function buildComparisonResult(
  currentRows: ReportRow[],
  previousRows: ReportRow[],
  definition: ServerReportDefinition,
  totalLabel: string,
  periods: { current: ReportComparisonPeriod; previous: ReportComparisonPeriod }
): ReportComparisonResult | null {
  const numericColumns = (definition.columns ?? []).filter(isNumericColumn);
  const totalColumns = numericColumns.filter(column => column.format !== 'percent');
  const numericKeys = totalColumns.map(column => column.key);
  if (numericColumns.length === 0) return null;

  if (hasCurrencyRows([...currentRows, ...previousRows])) {
    const currentByCurrency = sumNumericValuesByCurrency(
      currentRows.filter(row => row.rowType !== 'subtotal'),
      numericKeys,
      'currency'
    );
    const previousByCurrency = sumNumericValuesByCurrency(
      previousRows.filter(row => row.rowType !== 'subtotal'),
      numericKeys,
      'currency'
    );
    const currencies = new Set([
      ...Object.keys(currentByCurrency),
      ...Object.keys(previousByCurrency),
    ]);
    const totalRows = [...currencies].map(currency => {
      const current = currentByCurrency[currency] ?? {};
      const previous = previousByCurrency[currency] ?? {};
      return {
        comparisonType: 'total',
        comparisonLabel: totalLabel,
        currency,
        ...buildMetricComparison(current, previous, totalColumns),
      };
    });
    return {
      periods,
      data: [
        ...totalRows,
        ...buildRowComparisons(currentRows, previousRows, definition, numericColumns),
      ],
    };
  }

  const current = sumNumericValues(currentRows, numericKeys);
  const previous = sumNumericValues(previousRows, numericKeys);
  const row: ReportRow = { comparisonLabel: totalLabel };

  Object.assign(row, buildMetricComparison(current, previous, totalColumns));

  return {
    periods,
    data: [
      { ...row, comparisonType: 'total' },
      ...buildRowComparisons(currentRows, previousRows, definition, numericColumns),
    ],
  };
}
