import type { ReportComparisonResponse } from '@/api/reportServices';
import {
  DEFAULT_REPORT_RANKING,
  isEmptyFilterOperator,
  type ReportFilterState,
  type ReportRanking,
} from '@/app/validators/clientReportValidation';
import { createReportRowMatcher, rankReportRows } from '@/components/reports/reportViewUtils';
import type { TableColumn } from '@/types/tableViewer';
import { getLocaleTexts } from '@/i18n';
import { getCurrencyLabel } from '@/components/reports/reportCurrencyUtils';
import { sumReportHomeCurrencyRows, type ReportHomeCurrencyRow, type ReportHomeCurrencyValues } from '@ikxvxn/databi-sharedtypes';

function toFiniteNumber(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

export const filterComparisonRows = (
  comparison: ReportComparisonResponse | null,
  filters: ReportFilterState[],
  search: string,
  columns: TableColumn[],
  ranking: ReportRanking = DEFAULT_REPORT_RANKING,
  searchColumns: TableColumn[] = columns,
  includeHomeCurrencySummary = true
): ReportComparisonResponse | null => {
  const hasSummaryToNormalize = Boolean(
    comparison?.data.some((row) => row.homeCurrencySummary === true)
  );
  const comparisonForDisplay =
    comparison && hasSummaryToNormalize
      ? {
          ...comparison,
          data: comparison.data.flatMap((row) => {
            if (row.homeCurrencySummary !== true) return [row];
            if (!includeHomeCurrencySummary) return [];
            const metadata = row._homeCurrency as ReportHomeCurrencyValues | undefined;
            const currency = getCurrencyLabel(metadata?.currency ?? row.currency);
            const labels = getLocaleTexts().pages.clientReports;
            const approximate = Object.keys(metadata?.reasons ?? {}).length > 0;
            const metricValues = Object.fromEntries(
              Object.entries(metadata?.values ?? {})
                .filter(([key]) => /^(current|previous|change)_/.test(key))
                .map(([key, value]) => {
                  const number = typeof value !== 'string' || value.trim() === '' ? NaN : Number(value);
                  return [key, Number.isFinite(number) ? number : null];
                })
            );
            const currencyChanged = metadata?.currency && getCurrencyLabel(row.currency) !== currency;
            const unverifiedValues = currencyChanged
              ? Object.fromEntries(Object.keys(row)
                .filter(key => /^(current|previous|change|changePercent)_/.test(key))
                .map(key => [key, null]))
              : {};
            return [{
              ...row,
              ...unverifiedValues,
              ...metricValues,
              currency,
              comparisonLabel: labels.consolidatedHomeCurrencyFor(currency, approximate),
              _summaryDescription: approximate
                ? labels.consolidatedHomeCurrencyApproximateCalculation(labels.consolidatedHomeCurrencyCalculation)
                : labels.consolidatedHomeCurrencyCalculation,
            }];
          }),
        }
      : comparison;
  const hasHomeCurrencyRows = includeHomeCurrencySummary && comparisonForDisplay?.data.some(
    (row) => row.comparisonType === 'row' && row._homeCurrency !== undefined
  );
  if (
    !comparisonForDisplay ||
    (!hasHomeCurrencyRows && ranking.mode === 'none' &&
      !filters.some((filter) => isEmptyFilterOperator(filter.operator) || (filter.values?.length ?? filter.value.trim().length)) &&
      !search.trim())
  ) {
    return comparisonForDisplay;
  }

  const matchesFilters = createReportRowMatcher({ filters, search: '', columns });
  const matchesSearch = createReportRowMatcher({ filters: [], search });
  const details = rankReportRows(
    comparisonForDisplay.data.filter((row) => {
      if (row.comparisonType !== 'row') return false;
      const source = row.filterValues;
      const values = {
        ...(source && typeof source === 'object' && !Array.isArray(source) ? source : {}),
        ...row,
      };
      if (!matchesFilters(values)) return false;
      const searchable = Object.fromEntries(
        searchColumns.map((column) => [column.key, row[column.key]])
      );
      return matchesSearch(searchable);
    }),
    ranking
  );

  const totals = comparisonForDisplay.data
    .filter((row) => row.comparisonType === 'total' && row.homeCurrencySummary !== true)
    .flatMap((total) => {
      const scope = details.filter(
        (row) => total.currency === undefined || row.currency === total.currency
      );
      if (scope.length === 0) return [];

      const result: Record<string, unknown> = { ...total };
      Object.keys(total)
        .filter((key) => key.startsWith('previous_') || key.startsWith('current_'))
        .forEach((key) => {
          result[key] = scope.reduce((sum, row) => sum + toFiniteNumber(row[key]), 0);
        });
      Object.keys(total)
        .filter((key) => key.startsWith('previous_'))
        .forEach((previousKey) => {
          const rest = previousKey.slice('previous_'.length);
          const currentKey = `current_${rest.replace(/_\d{4}$/, '')}`;
          const current = toFiniteNumber(result[currentKey]);
          const previous = toFiniteNumber(result[previousKey]);
          result[`change_${rest}`] = current - previous;
          result[`changePercent_${rest}`] =
            previous === 0 ? (current === 0 ? 0 : null) : ((current - previous) / previous) * 100;
        });
      return [result];
    });

  const homeCurrency = hasHomeCurrencyRows
    ? sumReportHomeCurrencyRows(
        details as ReportHomeCurrencyRow[]
      )
    : undefined;
  if (homeCurrency) {
    const values: Record<string, string | null> = { ...homeCurrency.values };
    const reasons = { ...homeCurrency.reasons };
    const labels = getLocaleTexts().pages.clientReports;
    const approximate = Object.keys(reasons).length > 0;
    const homeTotal: Record<string, unknown> = {
      comparisonType: 'total',
      comparisonLabel: labels.consolidatedHomeCurrencyFor(
        getCurrencyLabel(homeCurrency.currency), approximate
      ),
      currency: getCurrencyLabel(homeCurrency.currency),
      homeCurrencySummary: true,
      _summaryDescription: approximate
        ? labels.consolidatedHomeCurrencyApproximateCalculation(labels.consolidatedHomeCurrencyCalculation)
        : labels.consolidatedHomeCurrencyCalculation,
    };
    Object.entries(homeCurrency.values).forEach(([key, value]) => {
      if (!key.startsWith('current_') && !key.startsWith('previous_')) return;
      homeTotal[key] = value === null ? null : Number(value);
    });
    Object.keys(homeCurrency.values)
      .filter((key) => key.startsWith('previous_'))
      .forEach((previousKey) => {
        const rest = previousKey.slice('previous_'.length);
        const currentKey = `current_${rest.replace(/_\d{4}$/, '')}`;
        const changeKey = `change_${rest}`;
        const percentageKey = `changePercent_${rest}`;
        const current = homeCurrency.values[currentKey];
        const previous = homeCurrency.values[previousKey];
        if (
          current === null || previous === null || current === undefined || previous === undefined
        ) {
          values[changeKey] = null;
          reasons[changeKey] = reasons[currentKey] ?? reasons[previousKey] ?? 'missing-data';
          homeTotal[changeKey] = null;
          homeTotal[percentageKey] = null;
          return;
        }
        const difference = sumReportHomeCurrencyRows([
          { _homeCurrency: { currency: homeCurrency.currency, values: { amount: current } } },
          {
            _homeCurrency: {
              currency: homeCurrency.currency,
              values: { amount: previous === '0' ? '0' : previous.startsWith('-') ? previous.slice(1) : `-${previous}` },
            },
          },
        ])?.values.amount;
        values[changeKey] = difference ?? null;
        if (reasons[currentKey] || reasons[previousKey]) {
          reasons[changeKey] = reasons[currentKey] ?? reasons[previousKey];
        }
        if (difference === null || difference === undefined) {
          reasons[changeKey] = 'invalid-data';
          homeTotal[changeKey] = null;
          homeTotal[percentageKey] = null;
          return;
        }
        const currentNumber = Number(current);
        const previousNumber = Number(previous);
        homeTotal[changeKey] = Number(difference);
        // Una variacion porcentual sobre cobertura parcial aparentaria una precision inexistente.
        homeTotal[percentageKey] = reasons[changeKey] ? null : previousNumber === 0
          ? currentNumber === 0 ? 0 : null
          : (Number(difference) / previousNumber) * 100;
      });
    homeTotal._homeCurrency = {
      currency: homeCurrency.currency,
      values,
      ...(Object.keys(reasons).length ? { reasons } : {}),
    } satisfies ReportHomeCurrencyValues;
    totals.push(homeTotal);
  }

  return { ...comparisonForDisplay, data: [...totals, ...details] };
};
