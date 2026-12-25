import type {
  ClientReportDefinition,
  ReportColumnDefinition,
  ReportParameterDefinition,
  ReportComparisonResponse,
  ReportSummary,
} from '@/api/reportServices';
import {
  getGroupColumnKey,
  getRowValue,
} from '@/components/reports/reportViewUtils';
import type {
  ReportSortState,
  ReportPivotAggregation,
  ReportHomeCurrencyRow,
  ReportHomeCurrencyValues,
} from '@ikxvxn/databi-sharedtypes';
import { getCurrencySymbol } from '@/components/reports/reportCurrencyUtils';
import type { TableColumn } from '@/types/tableViewer';
import {
  AMOUNT_IN_BASE_CURRENCY_FIELD,
  formatBaseCurrencyAmountLabel,
  isNumericParameterType,
  reportColumnKeys,
  sumReportHomeCurrencyRows,
} from '@ikxvxn/databi-sharedtypes';
import { formatReportAmount, type ReportAmountFormatter } from './reportNumberFormat';
import { getLocaleTexts } from '@/i18n';
import { getTableInfo } from '@/config/visibleSchema';

export interface ReportPivotState {
  key: string;
  label: string;
}

export interface ReportPivotDimension {
  key: string;
  label: string;
  type?: string;
}

const customerReportSourceFieldByColumn: Record<string, string> = {
  balance: 'Balance',
  creditLimit: 'CreditLimit',
  currency: 'CurrencyName',
  email: 'Email',
  name: 'FullName',
  phone: 'Phone',
};

export function getDefaultHiddenReportColumnKeys(
  report: ClientReportDefinition | undefined,
  origin: string | number | undefined
): string[] {
  if (report?.key === 'item-list') {
    if (!report.columns?.some(column => column.defaultVisible === true)) return [];
    return (report.columns ?? [])
      .filter(column => column.key !== 'groupValue' && column.defaultVisible !== true)
      .map(column => column.key);
  }
  if (report?.key !== 'customer-list') return [];
  const fields = getTableInfo(origin, 'Customer')?.fieldsByName;
  const defaultVisibleFields = fields
    ? new Set(
        [...fields.entries()]
          .filter(([, field]) => field.visible === true)
          .map(([key]) => key)
      )
    : new Set(['Id', 'Name', 'FullName', 'IsActive', 'Phone', 'Email', 'CurrencyName']);

  return (report.columns ?? [])
    .filter(column => column.key !== 'groupValue' && column.key !== 'customerHierarchy')
    .filter(column => !defaultVisibleFields.has(
      customerReportSourceFieldByColumn[column.key] ?? column.key
    ))
    .map(column => column.key);
}

/** Combina parametros y columnas descriptivas sin duplicar claves ni ofrecer medidas como dimensiones.
 * Anade moneda solo si existe en las filas y no esta declarada en el catalogo. */
export function buildReportGroupingOptions(
  report: ClientReportDefinition | undefined,
  rows: Record<string, unknown>[],
  currencyLabel: string
): ReportParameterDefinition[] {
  const parameters = report?.parameters ?? [];
  const keys = new Set(parameters.map(parameter => parameter.key));
  const descriptiveColumns = (report?.columns ?? [])
    .filter(column => column.key !== 'groupValue' && column.key !== 'customerHierarchy' &&
      !keys.has(column.key) && !isNumericParameterType(column.type ?? ''))
    .map(column => ({ key: column.key, name: column.label, type: column.type ?? 'string', tableName: 'report' }));
  const currencyKey = reportColumnKeys.currency;
  const needsCurrency = rows.some(row => Object.prototype.hasOwnProperty.call(row, currencyKey)) &&
    !keys.has(currencyKey) && !descriptiveColumns.some(column => column.key === currencyKey);
  return [
    ...parameters,
    ...descriptiveColumns,
    ...(needsCurrency ? [{ key: currencyKey, name: currencyLabel, type: 'string', tableName: 'report' }] : []),
  ];
}

/** Normaliza dimensiones vacias sin alterar los datos originales. */
function normalizePivotValue(value: unknown, emptyLabel: string): string {
  const normalized = String(value ?? '').trim();
  return normalized || emptyLabel;
}

/** Genera una clave estable para cada valor de pivote y medida. */
function pivotColumnKey(value: string, metric: string): string {
  return `pivot_${encodeURIComponent(value)}_${metric}`;
}

/** Agrega solo valores finitos; los grupos vacios no se convierten en ceros falsos. */
function aggregateValues(
  rows: Record<string, unknown>[],
  metricKey: string,
  aggregation: ReportPivotAggregation
): unknown {
  if (rows.length === 0) return undefined;
  if (aggregation === 'exists') return '✓';
  if (aggregation === 'count') return rows.length;

  const values = rows
    .map((row) => Number(row[metricKey]))
    .filter((value) => Number.isFinite(value));
  if (values.length === 0) return undefined;
  if (aggregation === 'average')
    return values.reduce((sum, value) => sum + value, 0) / values.length;
  if (aggregation === 'min') return Math.min(...values);
  if (aggregation === 'max') return Math.max(...values);
  return values.reduce((sum, value) => sum + value, 0);
}

/** Construye columnas y filas de pivote a partir de dimensiones y medidas del catalogo.
 * La moneda se mantiene como dimension para evitar sumar importes incompatibles. */
export function buildPivotReport(
  rows: Record<string, unknown>[],
  pivot: ReportPivotState,
  rowDimensions: ReportPivotDimension[],
  reportColumns: ReportColumnDefinition[],
  emptyLabel: string,
  subtotalLabel: string,
  aggregation: ReportPivotAggregation,
  includeSubtotals: boolean,
  currencyFormatter: ReportAmountFormatter
): { columns: TableColumn[]; rows: Record<string, unknown>[] } {
  const dimensions = rowDimensions
    .filter((dimension) => dimension.key !== pivot.key)
    .filter(
      (dimension, index, allDimensions) =>
        allDimensions.findIndex((candidate) => candidate.key === dimension.key) === index
    );
  const numericColumns = reportColumns.filter(
    (column) => column.format !== 'percent' && isNumericParameterType(column.type ?? '')
  );
  const rowKeys = dimensions.map((dimension) => dimension.key);
  const groups = new Map<string, Record<string, unknown>[]>();

  rows.forEach((row) => {
    const key = rowKeys
      .map((column) => normalizePivotValue(getRowValue(row, column), emptyLabel))
      .join('\u0001');
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  });

  const pivotValues = [
    ...new Set(rows.map((row) => normalizePivotValue(getRowValue(row, pivot.key), emptyLabel))),
  ];
  const columns: TableColumn[] = [
    ...(dimensions.some((dimension) => dimension.key === 'currency')
      ? [{ key: reportColumnKeys.currency, label: getLocaleTexts().pages.clientReports.currency, type: 'string' }]
      : []),
    ...dimensions
      .filter((dimension) => dimension.key !== 'currency')
      .map((dimension) => ({
        key: dimension.key,
        label: dimension.label,
        type: dimension.type,
      })),
    ...numericColumns.flatMap((column) =>
      pivotValues.map((value) => ({
        key: pivotColumnKey(value, column.key),
        label: `${column.label} · ${value}`,
        description: getLocaleTexts().pages.clientReports.pivotCalculation(
          aggregation, column.description ?? column.logicalExpression ?? column.label),
        type: aggregation === 'exists' ? 'string' : 'number',
        exportFormat:
          aggregation === 'exists' ? undefined : aggregation === 'count' || column.format === 'number' ? 'number' : 'currency',
        render: (cellValue: unknown, row: Record<string, unknown>) =>
          aggregation === 'exists'
            ? String(cellValue ?? '-')
            : aggregation === 'count' || column.format === 'number'
              ? cellValue == null
                ? '-'
                : formatReportAmount(Number(cellValue), currencyFormatter)
              : formatMonetaryValue(cellValue, currencyFormatter, row),
      }))
    ),
  ];

  const detailRows = [...groups.values()].map((groupRows) => {
    const result: Record<string, unknown> = {};
    dimensions.forEach((dimension) => {
      result[dimension.key] = normalizePivotValue(
        getRowValue(groupRows[0] ?? {}, dimension.key),
        emptyLabel
      );
    });
    pivotValues.forEach((value) => {
      const valueRows = groupRows.filter(
        (row) => normalizePivotValue(getRowValue(row, pivot.key), emptyLabel) === value
      );
      numericColumns.forEach((column) => {
        result[pivotColumnKey(value, column.key)] = aggregateValues(
          valueRows,
          column.key,
          aggregation
        );
      });
    });
    const homeCurrency = sumReportHomeCurrencyRows(
      groupRows as ReportHomeCurrencyRow[]
    );
    if (homeCurrency) {
      const values: Record<string, string | null> = {};
      const reasons: NonNullable<ReportSummary['homeCurrency']>['reasons'] = {};
      numericColumns.forEach((column) => {
        for (const value of pivotValues) {
          const valueRows = groupRows.filter(
            (row) => normalizePivotValue(getRowValue(row, pivot.key), emptyLabel) === value
          );
          const cellHomeCurrency = sumReportHomeCurrencyRows(
            valueRows as ReportHomeCurrencyRow[]
          );
          const key = pivotColumnKey(value, column.key);
          if (cellHomeCurrency && Object.hasOwn(cellHomeCurrency.values, column.key)) {
            values[key] = cellHomeCurrency.values[column.key];
            const reason = cellHomeCurrency.reasons?.[column.key];
            if (reason) reasons[key] = reason;
          }
        }
      });
      result._homeCurrency = {
        currency: homeCurrency.currency,
        values,
        ...(Object.keys(reasons).length ? { reasons } : {}),
      };
    }
    return result;
  });

  if (!includeSubtotals || dimensions.length === 0) return { columns, rows: detailRows };

  const firstDimension =
    dimensions.find((dimension) => dimension.key !== 'currency') ?? dimensions[0];
  const subtotalGroups = new Map<string, Record<string, unknown>[]>();
  detailRows.forEach((row) => {
    const key = JSON.stringify([row[firstDimension.key], row[reportColumnKeys.currency]]);
    const group = subtotalGroups.get(key) ?? [];
    group.push(row);
    subtotalGroups.set(key, group);
  });

  const rowsWithSubtotals: Record<string, unknown>[] = [];
  subtotalGroups.forEach((groupRows) => {
    rowsWithSubtotals.push(...groupRows);
    const groupValue = normalizePivotValue(groupRows[0][firstDimension.key], emptyLabel);
    const subtotal: Record<string, unknown> = {
      [firstDimension.key]: `${subtotalLabel} ${groupValue}`,
      rowType: 'subtotal',
    };
    dimensions.filter((dimension) => dimension.key !== firstDimension.key).forEach((dimension) => {
      if (dimension.key === reportColumnKeys.currency) {
        subtotal[dimension.key] = groupRows[0][dimension.key];
        return;
      }
      subtotal[dimension.key] = '';
    });
    pivotValues.forEach((value) => {
      numericColumns.forEach((column) => {
        const metricKey = pivotColumnKey(value, column.key);
        const metricRows = groupRows.filter((row) => row[metricKey] !== undefined);
        subtotal[metricKey] =
          aggregation === 'exists'
            ? metricRows.length > 0
              ? '✓'
              : undefined
            : aggregateValues(metricRows, metricKey, aggregation);
      });
    });
    rowsWithSubtotals.push(subtotal);
  });

  return { columns, rows: rowsWithSubtotals };
}

interface ComparisonColumnLabels {
  comparison: string;
  currentPeriod: string;
  previousPeriod: string;
  change: string;
  changePercent: string;
}

/** Formatea un importe con el simbolo de su fila; no cambia su moneda ni su magnitud. */
function formatMonetaryValue(
  value: unknown,
  currencyFormatter: ReportAmountFormatter,
  row: Record<string, unknown>
): string {
  if (value == null) {
    return row.homeCurrencySummary === true
      ? getLocaleTexts().pages.clientReports.unavailableAmount
      : '-';
  }
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return row.homeCurrencySummary === true
    ? getLocaleTexts().pages.clientReports.unavailableAmount : '-';
  return formatReportAmount(numericValue, currencyFormatter, getCurrencySymbol(row.currency), true);
}

function formatAgingInvoiceNumbers(value: unknown): string {
  if (!Array.isArray(value)) return '—';

  const numbers = value.flatMap((invoice) => {
    if (!invoice || typeof invoice !== 'object') return [];
    const number = (invoice as Record<string, unknown>).number;
    if (typeof number !== 'string' && typeof number !== 'number') return [];
    const text = String(number).trim();
    return text ? [text] : [];
  });

  return numbers.length ? numbers.join(', ') : '—';
}

export interface ReportHomeCurrencyColumnConfig {
  currency: string;
  metricKey: string;
}

export const HOME_CURRENCY_PRIMARY_METRIC_BY_REPORT: Readonly<Record<string, string>> = {
  invoices: 'total',
  sales: 'netSales',
  'total-billing': 'total',
  'accounts-receivable-aging': 'totalBalance',
};

/** Resuelve la moneda base y métrica principal calculadas por el servidor para reportes multimoneda. */
export function getReportHomeCurrencyColumnConfig(
  reportKey: string | undefined,
  rows: readonly Record<string, unknown>[],
  summary?: ReportSummary | null,
  salesCustomerMode?: string
): ReportHomeCurrencyColumnConfig | undefined {
  if (!reportKey || (reportKey === 'sales' && salesCustomerMode === 'consolidated')) {
    return undefined;
  }
  const metricKey = HOME_CURRENCY_PRIMARY_METRIC_BY_REPORT[reportKey];
  if (!metricKey) return undefined;

  const summaryCurrency = summary?.homeCurrency?.currency;
  const rowCurrency = rows.find(row => {
    const hc = row._homeCurrency as ReportHomeCurrencyValues | undefined;
    return typeof hc?.currency === 'string' && hc.currency.trim().length > 0;
  })?._homeCurrency as ReportHomeCurrencyValues | undefined;
  const currency =
    (typeof summaryCurrency === 'string' && summaryCurrency.trim()) ||
    rowCurrency?.currency?.trim();
  if (!currency) return undefined;

  return { currency, metricKey };
}

/** Proyecta en cada fila el importe en moneda base ya calculado por el servidor (sin convertir en cliente). */
export function attachReportHomeCurrencyColumnValues(
  rows: Record<string, unknown>[],
  metricKey: string | undefined
): Record<string, unknown>[] {
  if (!metricKey) return rows;
  return rows.map(row => {
    const hc = row._homeCurrency as ReportHomeCurrencyValues | undefined;
    const rawValue = !hc || hc.reasons?.[metricKey] ? null : hc.values?.[metricKey];
    const numeric = rawValue == null ? NaN : Number(rawValue);
    return {
      ...row,
      [AMOUNT_IN_BASE_CURRENCY_FIELD]: Number.isFinite(numeric) ? numeric : null,
    };
  });
}

/** Mantiene medidas y dependencias visibles aunque compartan clave con un parametro de agrupacion. */
export function buildReportColumns(
  selectedReport: ClientReportDefinition | undefined,
  groupBy: ReportSortState[],
  currencyFormatter: ReportAmountFormatter,
  currencyAware = false,
  homeCurrencyColumn?: ReportHomeCurrencyColumnConfig
): TableColumn[] {
  const groupingOptions = selectedReport?.parameters ?? [];
  const parameterColumnKeys = new Set(groupingOptions.map((option) => option.key));
  const requiredColumnKeys = new Set(
    selectedReport?.columns?.flatMap((column) => column.dependsOn ?? [])
  );
  const groupedParameterKeys = new Set(groupBy.map(group => group.key));
  const includeParameterColumns =
    selectedReport?.key === 'customer-list' || selectedReport?.key === 'item-list';
  const currencyColumn = selectedReport?.columns?.find((column) => column.key === 'currency');

  const columns: TableColumn[] = [
    ...(currencyAware
      ? [
          {
            key: 'currency',
            label: currencyColumn?.label ?? getLocaleTexts().pages.clientReports.currency,
            type: currencyColumn?.type ?? 'string',
          },
        ]
      : []),
    ...groupBy.map((group, index) => {
      const parameter = groupingOptions.find((option) => option.key === group.key);
      return {
        key: getGroupColumnKey(index),
        label: parameter?.name ?? group.key,
        type: parameter?.type,
      };
    }),
    ...(selectedReport?.columns ?? [])
      .filter(
        (column) =>
          column.key !== 'groupValue' &&
          column.key !== 'currency' &&
          !(parameterColumnKeys.has(column.key) && groupedParameterKeys.has(column.key)) &&
          (includeParameterColumns ||
            !parameterColumnKeys.has(column.key) ||
            Boolean(column.logicalExpression) ||
            requiredColumnKeys.has(column.key))
      )
      .map((column) => {
        const format = column.format ?? (column.type === 'number' ? 'currency' : undefined);
        const agingInvoiceColumn =
          selectedReport?.key === 'accounts-receivable-aging' && column.key === 'invoices';
        const render = format === 'percent'
          ? (value: unknown) => value == null ? '-' : `${Number(value).toFixed(2)}%`
          : format === 'currency'
            ? (value: unknown, row: Record<string, unknown>) =>
                formatMonetaryValue(value, currencyFormatter, row)
            : undefined;
        return {
          key: column.key,
          label: column.label,
          logicalExpression: column.logicalExpression,
          description: column.description,
          type: column.type,
          exportFormat: format,
          exportValue: agingInvoiceColumn ? formatAgingInvoiceNumbers : undefined,
          render: agingInvoiceColumn ? formatAgingInvoiceNumbers : render,
        };
      }),
  ];

  if (homeCurrencyColumn) {
    const baseCurrencyCol: TableColumn = {
      key: AMOUNT_IN_BASE_CURRENCY_FIELD,
      label: formatBaseCurrencyAmountLabel(homeCurrencyColumn.currency),
      description: getLocaleTexts().pages.clientReports.consolidatedHomeCurrencyCalculation,
      type: 'number',
      exportFormat: 'number' as const,
      homeCurrencyMetricKey: homeCurrencyColumn.metricKey,
      render: (value: unknown) => {
        if (value == null) return getLocaleTexts().pages.clientReports.unavailableAmount;
        const numericValue = Number(value);
        if (!Number.isFinite(numericValue)) {
          return getLocaleTexts().pages.clientReports.unavailableAmount;
        }
        return formatReportAmount(
          numericValue,
          currencyFormatter,
          getCurrencySymbol(homeCurrencyColumn.currency),
          true
        );
      },
    };
    const metricIndex = columns.findIndex((column) => column.key === homeCurrencyColumn.metricKey);
    if (metricIndex >= 0) {
      columns.splice(metricIndex + 1, 0, baseCurrencyCol);
    } else {
      columns.push(baseCurrencyCol);
    }
  }

  const hierarchyIndex = columns.findIndex((column) => column.key === 'customerHierarchy');
  if (hierarchyIndex > 0) {
    const [hierarchyColumn] = columns.splice(hierarchyIndex, 1);
    columns.unshift(hierarchyColumn);
  }

  return columns;
}

/** Genera las medidas actuales y de anos seleccionados con etiquetas recibidas del locale. */
export function buildComparisonColumns(
  selectedReport: ClientReportDefinition | undefined,
  comparison: ReportComparisonResponse | null,
  labels: ComparisonColumnLabels,
  currencyFormatter: ReportAmountFormatter,
  activeComparisonYear?: number,
  requestedYears?: number[]
): TableColumn[] {
  if (!comparison && !requestedYears?.length) return [];

  const baseColumns = (selectedReport?.columns ?? []).filter((column) => column.type === 'number');
  const comparisonYears = [
    ...new Set(
      requestedYears?.length
        ? requestedYears.map(String)
        : (comparison?.data ?? []).flatMap((row) =>
            Object.keys(row)
              .filter((key) => key.startsWith('previous_'))
              .map((key) => key.match(/_(\d{4})$/)?.[1])
              .filter((year): year is string => Boolean(year))
          )
    ),
  ];
  const selectedYear =
    activeComparisonYear !== undefined && comparisonYears.includes(String(activeComparisonYear))
      ? String(activeComparisonYear)
      : undefined;
  const years =
    comparisonYears.length > 0
      ? selectedYear === undefined
        ? comparisonYears
        : [selectedYear]
      : [comparison?.periods.previous.key ?? ''];
  return [
    { key: 'comparisonLabel', label: labels.comparison },
    ...((comparison?.data ?? []).some((row) => 'currency' in row) ||
    selectedReport?.columns?.some((column) => column.key === 'currency')
      ? [
          {
            key: 'currency',
            label:
              selectedReport?.columns?.find((column) => column.key === 'currency')?.label ??
              getLocaleTexts().pages.clientReports.currency,
          },
        ]
      : []),
    ...baseColumns.flatMap((column) => {
      const valueFormat = column.format ?? 'currency';
      const renderValue = valueFormat === 'percent'
        ? (value: unknown) => value == null ? '-' : `${Number(value).toFixed(2)}%`
        : valueFormat === 'currency'
          ? (value: unknown, row: Record<string, unknown>) =>
              formatMonetaryValue(value, currencyFormatter, row)
          : undefined;
      return [
        {
          key: `current_${column.key}`,
          label: `${column.label} · ${labels.currentPeriod}`,
          logicalExpression: column.logicalExpression,
          description: column.description,
          type: 'number',
          exportFormat: valueFormat,
          render: renderValue,
        },
        ...years.flatMap((year) => {
          const suffix = comparisonYears.length > 0 ? `_${year}` : '';
          return [
            {
              key: `previous_${column.key}${suffix}`,
              label: `${column.label} · ${year}`,
              logicalExpression: column.logicalExpression,
              description: column.description,
              type: 'number',
              exportFormat: valueFormat,
              render: renderValue,
            },
            {
              key: `change_${column.key}${suffix}`,
              label: `${column.label} · ${labels.change} ${year}`,
              description: getLocaleTexts().pages.clientReports.changeCalculation,
              type: 'number',
              exportFormat: valueFormat,
              render: renderValue,
            },
            {
              key: `changePercent_${column.key}${suffix}`,
              label: `${column.label} · % ${year}`,
              description: getLocaleTexts().pages.clientReports.changePercentCalculation,
              type: 'number',
              exportFormat: 'percent' as const,
              render: (value: unknown) => (value == null ? '-' : `${Number(value).toFixed(2)}%`),
            },
          ];
        }),
      ];
    }),
  ];
}

/** Une comparaciones por dimension y moneda, conservando un sufijo por ano en las medidas. */
export function buildMultiComparisonResponse(
  comparisons: Array<{ year: number; result: ReportComparisonResponse }>
): ReportComparisonResponse | null {
  const first = comparisons[0]?.result;
  if (!first) return null;

  const rows = new Map<string, Record<string, unknown>>();
  comparisons.forEach(({ year, result }) => {
    result.data.forEach((row) => {
      const key = `${String(row.comparisonType)}|${String(row.comparisonLabel)}|${String(row.currency ?? '')}`;
      const target = rows.get(key) ?? {
        comparisonType: row.comparisonType,
        comparisonLabel: row.comparisonLabel,
        filterValues: row.filterValues,
        ...(row.currency !== undefined ? { currency: row.currency } : {}),
      };
      const homeCurrency = row._homeCurrency;
      if (homeCurrency && typeof homeCurrency === 'object' && !Array.isArray(homeCurrency)) {
        const source = homeCurrency as ReportHomeCurrencyValues;
        const targetHome = (target._homeCurrency as ReportHomeCurrencyValues | undefined) ?? {
          currency: source.currency,
          values: {},
        };
        Object.entries(source.values ?? {}).forEach(([field, value]) => {
          const targetField = field.startsWith('previous_') ? `${field}_${year}` : field;
          targetHome.values[targetField] = value;
          const reason = source.reasons?.[field];
          if (reason) targetHome.reasons = { ...targetHome.reasons, [targetField]: reason };
        });
        target._homeCurrency = targetHome;
      }
      Object.keys(row).forEach((field) => {
        if (field.startsWith('current_')) {
          target[field] = row[field];
          return;
        }
        if (field.startsWith('previous_')) target[`${field}_${year}`] = row[field];
        if (field.startsWith('change_')) target[`${field}_${year}`] = row[field];
        if (field.startsWith('changePercent_')) target[`${field}_${year}`] = row[field];
      });
      rows.set(key, target);
    });
  });

  return { periods: first.periods, data: [...rows.values()] };
}
