import type { ServerReportDefinition, ReportExecutionResult } from './reportTypes.js';
import { buildReportSummary } from './reportSummary.js';
import { hasCurrencyRows, sumNumericValuesByCurrency } from './currency.js';
import { z } from 'zod';
import { fieldPathSchema } from '../schemas/common.js';
import { getServerTexts } from '../i18n/index.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import {
  isReportOptionFilter,
  isNumericParameterType,
  createReportOptionMatcher,
  getReportRowValue,
  sumReportHomeCurrencyRows,
  type ReportHomeCurrencyRow,
  type ReportHomeCurrencyValues,
  type ReportOptionFilter,
} from '@ikxvxn/databi-sharedtypes';

const PAGE_SIZE = 50;

const optionFiltersSchema = z.array(z.strictObject({
  key: fieldPathSchema,
  operator: z.enum(['equals', 'notEquals']),
  values: z.array(z.string().max(500).refine(value => value.trim().length > 0)).max(1000),
})).max(50);

export function validateReportOptionFilters(
  input: unknown,
  definition: ServerReportDefinition,
  lang?: string
): ReportOptionFilter[] {
  if (input === undefined) return [];
  const t = getServerTexts(lang);
  const parsed = optionFiltersSchema.safeParse(input);
  assertOrThrow(parsed.success, 400, t.REPORT_FILTER_INVALID);
  const types = new Map([
    ...(definition.columns ?? []).map(column => [column.key, column.type ?? ''] as const),
    ...(definition.parameters ?? []).map(parameter => [parameter.key, parameter.type] as const),
  ]);
  return parsed.data.map(filter => {
    const type = types.get(filter.key);
    assertOrThrow(type && isReportOptionFilter(type), 400, t.REPORT_FILTER_PARAMETER_UNAVAILABLE);
    assertOrThrow(type.toLowerCase() !== 'boolean' ||
      filter.values.every(value => value === 'true' || value === 'false'), 400, t.REPORT_FILTER_INVALID);
    return { ...filter, values: [...new Set(filter.values)] };
  });
}

type ReportRow = Record<string, unknown>;

type QueryFilters = Record<string, unknown> & {
  search?: unknown;
  sortBy?: unknown;
  sortDirection?: unknown;
  page?: unknown;
  pageSize?: unknown;
  groupBy?: unknown;
  currency?: unknown;
};

function normalizeText(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es-CR')
    .trim();
}

function getPage(value: unknown): number {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

function getPageSize(value: unknown): number {
  const pageSize = Number(value);
  return Number.isInteger(pageSize) && pageSize > 0 && pageSize <= 200 ? pageSize : PAGE_SIZE;
}

function isSubtotal(row: ReportRow): boolean {
  return row.rowType === 'subtotal';
}

function getGroupKey(row: ReportRow, previousGroup: string): string {
  const explicitGroup = normalizeText(row.groupValue);
  return isSubtotal(row) && !explicitGroup ? previousGroup : explicitGroup;
}

function sortRows(rows: ReportRow[], filters: QueryFilters, definition: ServerReportDefinition) {
  const sortBy = typeof filters.sortBy === 'string' ? filters.sortBy : undefined;
  if (!sortBy || !definition.columns?.some(column => column.key === sortBy)) return rows;

  const direction = filters.sortDirection === 'desc' ? -1 : 1;
  const groupBy = typeof filters.groupBy === 'string' ? filters.groupBy : undefined;
  const groupOrder = new Map<string, number>();
  let previousGroup = '';
  const entries = rows.map((row, index) => {
    const groupKey = groupBy ? getGroupKey(row, previousGroup) : '';
    if (groupBy && !isSubtotal(row)) previousGroup = groupKey;
    if (groupBy && !groupOrder.has(groupKey)) groupOrder.set(groupKey, groupOrder.size);
    return { row, index, groupKey, subtotal: isSubtotal(row) };
  });
  const column = definition.columns.find(item => item.key === sortBy);
  const numeric = isNumericParameterType(column?.type ?? '');

  entries.sort((left, right) => {
    if (groupBy && left.groupKey !== right.groupKey) {
      return (
        groupOrder.get(left.groupKey)! - groupOrder.get(right.groupKey)! || left.index - right.index
      );
    }
    if (left.subtotal !== right.subtotal) return left.subtotal ? 1 : -1;
    if (left.subtotal) return left.index - right.index;

    const result = numeric
      ? Number(left.row[sortBy]) - Number(right.row[sortBy])
      : normalizeText(left.row[sortBy]).localeCompare(normalizeText(right.row[sortBy]), 'es-CR', {
          numeric: true,
          sensitivity: 'base',
        });
    return result === 0 ? left.index - right.index : result * direction;
  });

  return entries.map(entry => entry.row);
}

function filterRows(
  rows: ReportRow[],
  filters: QueryFilters,
  optionFilters: ReportOptionFilter[]
): ReportRow[] {
  const search = normalizeText(filters.search);
  const currency = normalizeText(filters.currency);
  const hasCurrencyFilter = Boolean(currency) && currency !== 'todos' && currency !== 'all';
  const conditions = optionFilters.filter(({ values }) => values.length).map(
    ({ key, operator, values }) => ({ key, matches: createReportOptionMatcher(operator, values) })
  );
  if (!search && !hasCurrencyFilter && !conditions.length) return rows;
  return rows.filter(row => {
    const matchesSearch =
      !search || Object.entries(row).some(([key, value]) =>
        key !== 'customerFamilyPath' && key !== 'customerFamilyGrouped' &&
        normalizeText(value).includes(search)
      );
    const matchesCurrency = !hasCurrencyFilter || normalizeText(row.currency) === currency;
    return matchesSearch && matchesCurrency && (!conditions.length ||
      (!isSubtotal(row) && conditions.every(({ key, matches }) => matches(getReportRowValue(row, key)))));
  });
}

function updateSummary(summary: unknown, rows: ReportRow[]): unknown {
  if (!summary || typeof summary !== 'object') return summary;
  const current = summary as {
    label?: unknown;
    values?: Record<string, unknown>;
    valuesByCurrency?: Record<string, Record<string, number>>;
    homeCurrency?: ReportHomeCurrencyValues;
  };
  if (!current.values || typeof current.values !== 'object') return summary;
  const detailRows = rows.filter(row => !isSubtotal(row));
  const homeCurrency = sumReportHomeCurrencyRows(
    detailRows as ReportHomeCurrencyRow[]
  );
  const { homeCurrency: _oldHomeCurrency, ...summaryWithoutHomeCurrency } = current;
  if (current.valuesByCurrency || hasCurrencyRows(detailRows)) {
    return {
      ...summaryWithoutHomeCurrency,
      values: {},
      valuesByCurrency: sumNumericValuesByCurrency(
        detailRows,
        [
          ...new Set([
            ...Object.keys(current.values),
            ...Object.values(current.valuesByCurrency ?? {}).flatMap(values => Object.keys(values)),
          ]),
        ],
        'currency'
      ),
      ...(homeCurrency ? { homeCurrency } : {}),
    };
  }

  const values = Object.fromEntries(
    Object.keys(current.values).map(key => [
      key,
      detailRows.reduce((total, row) => {
        const value = Number(row[key]);
        return Number.isFinite(value) ? total + value : total;
      }, 0),
    ])
  );
  return { ...summaryWithoutHomeCurrency, values, ...(homeCurrency ? { homeCurrency } : {}) };
}

function ensureSummary(
  result: ReportExecutionResult,
  rows: ReportRow[],
  definition: ServerReportDefinition,
  label: string
): ReportExecutionResult {
  if (result.summary) return result;

  const numericKeys = (definition.columns ?? [])
    .filter(column =>
      column.format !== 'percent' &&
      isNumericParameterType(column.type ?? '')
    )
    .map(column => column.key);
  if (
    numericKeys.length === 0 &&
    !sumReportHomeCurrencyRows(
      rows as ReportHomeCurrencyRow[]
    )
  ) return result;

  return {
    ...result,
    summary: buildReportSummary(
      rows.filter(row => !isSubtotal(row)),
      { label, numericKeys }
    ),
  };
}

export function applyReportQuery<TRow>(
  result: ReportExecutionResult<TRow>,
  filters: QueryFilters,
  definition: ServerReportDefinition,
  summaryLabel = 'Total general',
  options: { paginate?: boolean; optionFilters?: ReportOptionFilter[] } = {}
): ReportExecutionResult<TRow> & {
  pagination: { page: number; pageSize: number; totalItems: number; totalPages: number };
} {
  const rows = result.data as ReportRow[];
  const resultWithSummary = ensureSummary(result, rows, definition, summaryLabel);
  const filteredRows = filterRows(rows, filters, options.optionFilters ?? []);
  const sortedRows = sortRows(filteredRows, filters, definition);
  const page = getPage(filters.page);
  const pageSize = getPageSize(filters.pageSize);
  const start = (page - 1) * pageSize;
  const paginate = options.paginate !== false;

  return {
    ...resultWithSummary,
    data: (paginate ? sortedRows.slice(start, start + pageSize) : sortedRows) as TRow[],
    summary:
      filteredRows === rows
        ? resultWithSummary.summary
        : updateSummary(resultWithSummary.summary, filteredRows),
    pagination: {
      page: paginate ? page : 1,
      pageSize: paginate ? pageSize : sortedRows.length,
      totalItems: sortedRows.length,
      totalPages: Math.ceil(sortedRows.length / pageSize),
    },
  };
}
