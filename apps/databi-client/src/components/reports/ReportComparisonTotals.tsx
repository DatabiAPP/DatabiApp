'use client';

import { ArrowDownRight, ArrowUpRight, Info, Minus } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { TableState } from '@/components/tableState';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { TableColumn } from '@/types/tableViewer';
import { getLocaleTexts } from '@/i18n';

interface ReportComparisonTotalsProps {
  title: string;
  columns: TableColumn[];
  rows: Record<string, unknown>[];
  currencyLabel: string;
  loading?: boolean;
  loadingText?: string;
  periods: {
    current: { label: string; range: string };
    previous: { label: string; range: string };
  };
}

export default function ReportComparisonTotals({
  title,
  columns,
  rows,
  currencyLabel,
  loading = false,
  loadingText = '',
  periods,
}: ReportComparisonTotalsProps) {
  const changeLabel = 'Variación';
  const changePercentLabel = 'Variación %';
  const metrics = columns
    .filter((column) => column.key.startsWith('current_'))
    .map((currentColumn) => {
      const metricKey = currentColumn.key.slice('current_'.length);
      return {
        key: metricKey,
        currentColumn,
      };
    });
  const comparisonYears = [
    ...new Set(
      columns
        .map((column) => column.key.match(/^previous_.+_(\d{4})$/)?.[1])
        .filter((year): year is string => Boolean(year))
    ),
  ];

  return (
    <section
      className="sticky top-0 z-20 min-w-0 max-w-full space-y-3 border-t bg-card pb-3 pt-5 tabular-nums"
      aria-label={title}
    >
      {loading ? (
        <TableState
          icon={<Spinner className="size-8 text-muted-foreground" />}
          text={loadingText}
        />
      ) : (
        <>
      <div>
        <h3 className="text-base font-semibold">{title}</h3>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span>
            {periods.current.label}: {periods.current.range}
          </span>
          <span>
            {periods.previous.label}: {periods.previous.range}
          </span>
        </div>
      </div>
      {rows.map((row, rowIndex) => (
        <div key={`${String(row.currency ?? 'all')}-${rowIndex}`} className="space-y-2">
          {row.homeCurrencySummary === true ? (
            <div className="flex items-center gap-1.5">
              <h4 className="text-sm font-semibold">{String(row.comparisonLabel ?? '')}</h4>
              {typeof row._summaryDescription === 'string' && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      className="inline-flex shrink-0 rounded-sm text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring print:hidden"
                      aria-label={getLocaleTexts().pages.dataViewer.calculationHelp(
                        String(row.comparisonLabel ?? '')
                      )}
                    >
                      <Info className="size-3.5" aria-hidden="true" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent
                    side="top"
                    sideOffset={6}
                    collisionPadding={16}
                    className="w-max max-w-[calc(100vw-2rem)] whitespace-normal text-wrap"
                  >
                    <p>{row._summaryDescription}</p>
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
          ) : row.currency !== undefined && (
            <h4 className="text-sm font-semibold">
              {currencyLabel}: {String(row.currency)}
            </h4>
          )}
          <div className="grid min-w-0 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {metrics.map(({ key, currentColumn }) => {
              const years = comparisonYears.length > 0 ? comparisonYears : [periods.previous.label];
              const firstPreviousColumn = columns.find(
                (column) => column.key === `previous_${key}`
              );
              const firstChangeColumn = columns.find((column) =>
                column.key.startsWith(`change_${key}`)
              );
              const firstPercentColumn = columns.find(
                (column) => column.key === `changePercent_${key}`
              );

              return (
                <Card key={key} className="min-w-0 gap-3 rounded-lg py-4 shadow-none">
                  <CardHeader className="px-4 pb-0">
                    <CardTitle className="text-sm">
                      {currentColumn.label.split(' (')[0]}
                      {currentColumn.headerAdornment && <span className="print:hidden"> {currentColumn.headerAdornment}</span>}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 px-4">
                    <div className="space-y-3 text-sm">
                      <div>
                        <p className="text-muted-foreground">{periods.current.label}</p>
                        <p className="text-lg font-semibold">
                          {currentColumn.render
                            ? currentColumn.render(row[currentColumn.key], row)
                            : String(row[currentColumn.key] ?? '-')}
                        </p>
                      </div>
                      {years.map((year) => {
                        const suffix = comparisonYears.length > 0 ? `_${year}` : '';
                        const previousColumn =
                          columns.find((column) => column.key === `previous_${key}${suffix}`) ??
                          firstPreviousColumn;
                        const changeColumn =
                          columns.find((column) => column.key === `change_${key}${suffix}`) ??
                          firstChangeColumn;
                        const percentColumn =
                          columns.find(
                            (column) => column.key === `changePercent_${key}${suffix}`
                          ) ?? firstPercentColumn;
                        const change = Number(row[changeColumn?.key ?? '']);
                        const positive = change > 0;
                        const negative = change < 0;
                        const TrendIcon = positive ? ArrowUpRight : negative ? ArrowDownRight : Minus;
                        const trendClass = positive
                          ? 'text-emerald-600'
                          : negative
                            ? 'text-rose-600'
                            : 'text-muted-foreground';
                        return (
                          <div key={year} className="grid grid-cols-3 gap-2">
                            <div>
                              <p className="text-muted-foreground">{year}</p>
                              <p className="text-muted-foreground">
                                {previousColumn?.render
                                  ? previousColumn.render(row[previousColumn.key], row)
                                  : String(row[previousColumn?.key ?? ''] ?? '-')}
                              </p>
                            </div>
                            <div>
                              <p className="text-muted-foreground">{changeLabel}</p>
                              <p className={`flex items-center gap-1 ${trendClass}`}>
                                <TrendIcon className="size-3.5" aria-hidden="true" />
                                {changeColumn?.render
                                  ? changeColumn.render(row[changeColumn.key], row)
                                  : '-'}
                              </p>
                            </div>
                            <div>
                              <p className="text-muted-foreground">{changePercentLabel}</p>
                              <p className={trendClass}>
                                {percentColumn?.render
                                  ? percentColumn.render(row[percentColumn.key], row)
                                  : '-'}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      ))}
        </>
      )}
    </section>
  );
}
