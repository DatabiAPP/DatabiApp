import type { ClientReportDefinition } from '@/api/reportServices';

import {
  getTableAliasesForOrigin,
  isNumericParameterType,
  TypeOfOriginEnum,
} from '@ikxvxn/databi-sharedtypes';
import type {
  ReportAliasDefinition,
  ReportSortState,
} from '@ikxvxn/databi-sharedtypes';
import { currentLang, getLocaleTexts } from '@/i18n';
import { formatPublicPriceFormula } from '@/utils/pricingPercentage';
import { getParamAliasForSource } from '@/i18n/sourceAliases';
import {
  isEmptyFilterOperator,
  normalizeReportViewConfiguration,
} from '@/app/validators/clientReportValidation';
import {
  DATE_PRESET_KEYS,
  toIsoDateFromDisplay,
  type DatePresetKey,
} from '@/components/reports/reportDatePresets';
import { getGroupColumnKey } from '@/components/reports/reportViewUtils';

export const filterReportCatalog = (
  reports: readonly ClientReportDefinition[],
  allowedReportKeys?: readonly string[]
): ClientReportDefinition[] => {
  if (!allowedReportKeys) return [...reports];
  const allowedKeys = new Set(allowedReportKeys);
  return reports.filter((report) => allowedKeys.has(report.key));
};

export const sanitizeReportTemplateFilters = (
  filters: Record<string, unknown>,
  report: ClientReportDefinition | undefined
): Record<string, unknown> => {
  const periodKeys = new Set(['startDate', 'endDate', 'datePreset', 'customPeriodActive']);
  const comparisonKeys = new Set(['comparison', 'activeComparisonYear', 'showAllComparisonYears']);
  const hasPeriod = report?.filters.some((filter) => filter.type === 'date') ?? false;
  const hasComparison =
    hasPeriod &&
    Boolean(report?.columns?.some((column) => isNumericParameterType(column.type ?? '')));
  return Object.fromEntries(
    Object.entries(filters).filter(([key]) =>
      periodKeys.has(key) ? hasPeriod : comparisonKeys.has(key) ? hasComparison : true
    )
  );
};

export function formatDynamicReportColumnKey(
  key: string,
  getBaseLabel: (field: string) => string,
  labels: ReturnType<typeof getLocaleTexts>['pages']['clientReports'],
  candidateMetrics: readonly string[] = []
): string {
  if (key === 'currency') return labels.currency;
  if (key === 'comparisonLabel') return labels.comparison;
  const comparison = /^(current|previous|changePercent|change)_(.+?)(?:_(\d{4}))?$/.exec(key);
  if (comparison) {
    const [, kind, field, year] = comparison;
    const period =
      kind === 'current'
        ? labels.currentPeriod
        : kind === 'previous'
          ? (year ?? labels.previousPeriod)
          : `${kind === 'change' ? labels.change : labels.changePercent}${year ? ` ${year}` : ''}`;
    return `${getBaseLabel(field)} · ${period}`;
  }
  if (key.startsWith('pivot_')) {
    const metrics = [...new Set(candidateMetrics)].sort(
      (first, second) => second.length - first.length
    );
    const metric = metrics.find((field) => key.endsWith(`_${field}`));
    if (metric) {
      const encodedValue = key.slice('pivot_'.length, -(metric.length + 1));
      try {
        return `${getBaseLabel(metric)} · ${decodeURIComponent(encodedValue)}`;
      } catch {
        return `${getBaseLabel(metric)} · ${encodedValue}`;
      }
    }
  }
  return getBaseLabel(key);
}

export const getReportSummaryFieldLabel = (
  key: string,
  localizedReport: ClientReportDefinition | undefined,
  aliases?: ReportAliasDefinition,
  origin?: TypeOfOriginEnum
): string => {
  const labels = getLocaleTexts().pages.clientReports;
  const getBaseLabel = (field: string) =>
    field === 'currency'
      ? labels.currency
      : (localizedReport?.columns?.find((column) => column.key === field)?.label ??
        getReportFieldLabel(localizedReport, aliases, field, origin));
  const candidateMetrics = [
    ...(localizedReport?.columns?.map((column) => column.key) ?? []),
    ...Object.keys(aliases?.columns ?? {}),
  ];
  return formatDynamicReportColumnKey(key, getBaseLabel, labels, candidateMetrics);
};

export const restoreReportTemplateConfiguration = (
  filters: Record<string, unknown>,
  fallbackRange: { startDate: string; endDate: string }
): ReturnType<typeof normalizeReportViewConfiguration> & {
  datePreset: DatePresetKey | '';
  customPeriodActive: boolean;
  startDate: string;
  endDate: string;
  sortState: ReportSortState | null;
  showAllComparisonYears: boolean;
  activeComparisonYear: number | null;
} => {
  const configuration = normalizeReportViewConfiguration(filters);
  const datePreset = DATE_PRESET_KEYS.find((key) => key === filters.datePreset) ?? '';
  const startDate =
    typeof filters.startDate === 'string'
      ? toIsoDateFromDisplay(filters.startDate.replaceAll('-', '/'))
      : '';
  const endDate =
    typeof filters.endDate === 'string'
      ? toIsoDateFromDisplay(filters.endDate.replaceAll('-', '/'))
      : '';
  const sortState: ReportSortState | null =
    typeof filters.sortBy === 'string' &&
    filters.sortBy.trim() &&
    (filters.sortDirection === 'asc' || filters.sortDirection === 'desc')
      ? { key: filters.sortBy.trim(), direction: filters.sortDirection }
      : null;
  return {
    ...configuration,
    datePreset,
    customPeriodActive:
      !datePreset &&
      (typeof filters.customPeriodActive === 'boolean'
        ? filters.customPeriodActive
        : Boolean(startDate && endDate)),
    startDate: startDate || fallbackRange.startDate,
    endDate: endDate || fallbackRange.endDate,
    sortState,
    showAllComparisonYears:
      configuration.comparisonYears.length > 0 &&
      (typeof filters.showAllComparisonYears === 'boolean'
        ? filters.showAllComparisonYears
        : configuration.comparisonYears.length > 1),
    activeComparisonYear:
      typeof filters.activeComparisonYear === 'number' &&
      configuration.comparisonYears.includes(filters.activeComparisonYear)
        ? filters.activeComparisonYear
        : (configuration.comparisonYears[0] ?? null),
  };
};

export const HANDLED_REPORT_SUMMARY_FILTER_KEYS = new Set<string>([
  'startDate',
  'endDate',
  'datePreset',
  'customPeriodActive',
  'currency',
  'search',
  'groupBy',
  'pivotBy',
  'pivotAggregation',
  'pivotRowMode',
  'comparison',
  'activeComparisonYear',
  'showAllComparisonYears',
  'filterBy',
  'ranking',
  'hiddenColumnKeys',
  'rowVisibility',
  'sortBy',
  'sortDirection',
]);

export interface ReportConfigurationSummaryField {
  label: string;
  value: string;
  items?: string[];
  sortDirection?: 'asc' | 'desc';
}

export const buildReportConfigurationSummary = (
  filters: Record<string, unknown>,
  visibleColumns: string[],
  labels: ReturnType<typeof getLocaleTexts>['pages']['clientReports'],
  getFieldLabel: (key: string) => string,
  report?: ClientReportDefinition,
  options?: { omitDefaultRowVisibility?: boolean; omitHiddenColumns?: boolean }
): ReportConfigurationSummaryField[] => {
  if (report) {
    filters = sanitizeReportTemplateFilters(filters, report);
  }
  const configuration = restoreReportTemplateConfiguration(filters, { startDate: '', endDate: '' });
  const groupedColumnLabels = new Map(
    configuration.groupBy.map((group, index) => [
      getGroupColumnKey(index),
      getFieldLabel(group.key),
    ])
  );
  const getColumnLabel = (key: string) =>
    key === 'currency' ? labels.currency : (groupedColumnLabels.get(key) ?? getFieldLabel(key));
  const directionLabel = (direction: string) => (direction === 'desc' ? '↓' : '↑');
  const preset = Object.entries(labels.datePresets).find(
    ([key]) => key === filters.datePreset
  )?.[1];
  const formatFilterValue = (key: string, value: string) => {
    const type =
      report?.parameters?.find((parameter) => parameter.key === key)?.type ??
      report?.columns?.find((column) => column.key === key)?.type;
    if (type !== 'boolean') return value;
    const booleanLabels = getLocaleTexts().pages.dataViewer;
    return value === 'true'
      ? booleanLabels.boolTrue
      : value === 'false'
        ? booleanLabels.boolFalse
        : value;
  };
  const groupItems = configuration.groupBy.map(
    (group, index) =>
      `${index + 1}. ${getFieldLabel(group.key)} (${directionLabel(group.direction)})`
  );
  const comparisonItems = configuration.comparisonYears.map(String);
  const filterItems = configuration.filterBy.filter(condition => condition.values?.length !== 0).map(
    (condition) =>
      `${condition.key ? `${getFieldLabel(condition.key)}: ` : ''}${labels.filterOperators[condition.operator]}${isEmptyFilterOperator(condition.operator) ? '' : ` ${(condition.values ?? [condition.value]).map(value => formatFilterValue(condition.key, value)).join(', ')}${condition.operator === 'between' ? ` - ${condition.secondValue}` : ''}`}`
  );
  const visibleColumnItems = visibleColumns.map(getColumnLabel);
  const hiddenColumnItems = configuration.hiddenColumnKeys.map(getColumnLabel);
  const hasSortBy = typeof filters.sortBy === 'string' && Boolean(filters.sortBy);
  const rawSortDirection =
    filters.sortDirection === 'asc' || filters.sortDirection === 'desc'
      ? filters.sortDirection
      : undefined;
  const sortDirectionText =
    rawSortDirection === 'desc'
      ? getLocaleTexts().common.ariaLabels.sortDescending
      : rawSortDirection === 'asc'
        ? getLocaleTexts().common.ariaLabels.sortAscending
        : '';
  const hasExplicitRowVisibility =
    !options?.omitDefaultRowVisibility || typeof filters.rowVisibility === 'string';

  const entries: ReportConfigurationSummaryField[] = [
    {
      label: labels.savedDateRange,
      value: [filters.startDate, filters.endDate].filter(Boolean).join(' - '),
    },
    {
      label: labels.datePreset,
      value: preset ?? (filters.customPeriodActive ? labels.customPeriod : ''),
    },
    {
      label: labels.savedCurrency,
      value: filters.currency === 'ALL' ? labels.allCurrencies : String(filters.currency ?? ''),
    },
    { label: labels.savedSearch, value: String(filters.search ?? '') },
    {
      label: labels.savedGrouping,
      value: groupItems.join('; '),
      ...(groupItems.length ? { items: groupItems } : {}),
    },
    {
      label: labels.savedPivot,
      value: configuration.pivotBy
        ? [
            getFieldLabel(configuration.pivotBy),
            labels.pivotAggregations[configuration.pivotAggregation],
            labels.pivotRowModes[configuration.pivotRowMode],
          ].join(' / ')
        : '',
    },
    {
      label: labels.savedComparison,
      value: comparisonItems.join(', '),
      ...(comparisonItems.length ? { items: comparisonItems } : {}),
    },
    {
      label: labels.comparisonYear,
      value: configuration.comparisonYears.length
        ? configuration.showAllComparisonYears
          ? labels.comparisonAllYears
          : typeof filters.activeComparisonYear === 'number'
            ? String(configuration.activeComparisonYear)
            : ''
        : '',
    },
    {
      label: labels.savedAdvancedFilters,
      value: filterItems.join('; '),
      ...(filterItems.length ? { items: filterItems } : {}),
    },
    {
      label: labels.savedRanking,
      value:
        configuration.ranking.mode === 'none'
          ? ''
          : `${configuration.ranking.mode === 'top' ? labels.rankingTop : labels.rankingBottom}: ${getFieldLabel(configuration.ranking.key)} (${configuration.ranking.count} ${labels.rankingCount.toLocaleLowerCase()})`,
    },
    {
      label: labels.columnVisibility,
      value: visibleColumnItems.join(', '),
      ...(visibleColumnItems.length ? { items: visibleColumnItems } : {}),
    },
    {
      label: labels.savedHiddenColumns,
      value: options?.omitHiddenColumns ? '' : hiddenColumnItems.join(', '),
      ...(!options?.omitHiddenColumns && hiddenColumnItems.length ? { items: hiddenColumnItems } : {}),
    },
    {
      label: labels.savedView,
      value: !hasExplicitRowVisibility
        ? ''
        : configuration.rowVisibility === 'subtotals'
          ? labels.rowVisibilitySummary
          : configuration.rowVisibility === 'totals'
            ? labels.comparisonTotals
            : labels.rowVisibilityDetailed,
    },
    {
      label: labels.savedSorting,
      value: hasSortBy
        ? `${getColumnLabel(String(filters.sortBy))} (${directionLabel(String(filters.sortDirection))})`
        : sortDirectionText,
      ...(!hasSortBy && rawSortDirection ? { sortDirection: rawSortDirection } : {}),
    },
  ];
  return entries.filter((field) => field.value.trim());
};

export function getReportFieldLabel(
  report: ClientReportDefinition | undefined,
  aliases: ReportAliasDefinition | undefined,
  key: string,
  origin?: TypeOfOriginEnum
): string {
  if (key === 'currency') return getLocaleTexts().pages.clientReports.currency;
  if (key.trim().toLowerCase() === 'consolidatedcustomer') {
    return getParamAliasForSource(origin, 'Customer', key);
  }
  const explicit = aliases?.columns?.[key] ?? aliases?.parameters?.[key];
  if (explicit) return explicit;

  const parameter = report?.parameters?.find((candidate) => candidate.key === key);
  const column = report?.columns?.find((candidate) => candidate.key === key);
  const tableAliases = getTableAliasesForOrigin(origin, currentLang) ?? {};
  const getFieldAlias = (tableName: string) => {
    const aliasTableName =
      origin === TypeOfOriginEnum.quickbooks_desktop && tableName === 'ItemInventory'
        ? 'Items'
        : tableName;
    return (
      tableAliases[aliasTableName]?.fields?.[key] ??
      tableAliases[aliasTableName]?.paramAliases?.[key]
    );
  };
  const tableNames = [
    ...new Set([
      ...(parameter ? [parameter.tableName] : []),
      ...(report?.parameterTables ?? []),
      ...(report?.requiredSourceTables ?? []),
      ...(report?.requiredSourceTable ? [report.requiredSourceTable] : []),
    ]),
  ];
  for (const tableName of tableNames) {
    const alias = getFieldAlias(tableName);
    if (alias) return alias;
  }

  const sharedAliases = new Set(
    Object.keys(tableAliases)
      .map(getFieldAlias)
      .filter((alias): alias is string => Boolean(alias))
  );
  if (sharedAliases.size === 1) return [...sharedAliases][0];
  return parameter?.name ?? column?.label ?? key;
}

/** Traduce operandos para presentacion; nunca modifica la formula enviada al servidor. */
function localizeAggregateExpression(
  expression: string,
  resolveOperand: (fieldName: string, tableName?: string) => string
): string {
  return expression.replace(
    /\bsum\(\s*([A-Za-z_][A-Za-z0-9_]*)\.([A-Za-z_][A-Za-z0-9_]*)\s*\)/g,
    (_match, tableName: string, fieldName: string) =>
      `Σ(${resolveOperand(fieldName, tableName)})`
  );
}

/** Localiza etiquetas y ayuda sin mutar el catálogo ni las dependencias de las fórmulas. */
export function mapReportAliases(
  report: ClientReportDefinition,
  aliases: ReportAliasDefinition | undefined,
  origin?: TypeOfOriginEnum
): ClientReportDefinition {
  const resolveOperand = (fieldName: string, tableName?: string) =>
    (tableName ? aliases?.formulaOperands?.[`${tableName}.${fieldName}`] : undefined) ??
    (report.columns?.some((candidate) => candidate.key === fieldName)
      ? getReportFieldLabel(report, aliases, fieldName, origin)
      : aliases?.formulaOperands?.[fieldName]) ??
    getReportFieldLabel(report, aliases, fieldName, origin);
  return {
    ...report,
    name: aliases?.name ?? report.name,
    columns: report.columns?.map((column) => {
      const label = getReportFieldLabel(report, aliases, column.key, origin);
      const logicalExpression = column.logicalExpression
        ? localizeAggregateExpression(column.logicalExpression, resolveOperand)
        : undefined;
      const description = column.description ?? aliases?.columnDescriptions?.[column.key];
      const isSum = /^sum\(\s*[A-Za-z_][A-Za-z0-9_]*\.[A-Za-z_][A-Za-z0-9_]*\s*\)$/.test(
        column.logicalExpression ?? ''
      );
      const usesOperandLabel = isSum && Boolean(aliases?.aggregateColumns?.includes(column.key));
      return {
        ...column,
        label: usesOperandLabel ? logicalExpression! : label,
        description: description
          ? report.key === 'item-list' && column.key === 'suggestedPrice' && column.description
            ? formatPublicPriceFormula(column.description)
            : localizeAggregateExpression(description, resolveOperand).replace(
              /\{(?:([A-Za-z_][A-Za-z0-9_]*)\.)?([A-Za-z_][A-Za-z0-9_]*)\}/g,
              (_match, tableName: string | undefined, fieldName: string) =>
                resolveOperand(fieldName, tableName)
            )
          : undefined,
        logicalExpression: isSum ? undefined : logicalExpression,
      };
    }),
    parameters: report.parameters?.map((parameter) => ({
      ...parameter,
      name: getReportFieldLabel(report, aliases, parameter.key, origin),
    })),
  };
}
