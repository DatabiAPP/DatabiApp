'use client';

import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { TableColumn } from '@/types/tableViewer';

interface ReportComparisonProps {
  title: string;
  columns: TableColumn[];
  rows: Record<string, unknown>[];
  periods: {
    current: { label: string; range: string };
    previous: { label: string; range: string };
  } | null;
}

export default function ReportComparison({ title, columns, rows, periods }: ReportComparisonProps) {
  const comparisonRow = rows[0];
  if (!comparisonRow || !periods) return null;

  const metrics = columns
    .filter((column) => column.key.startsWith('current_'))
    .map((currentColumn) => {
      const metricKey = currentColumn.key.slice('current_'.length);
      return {
        key: metricKey,
        currentColumn,
        previousColumn: columns.find((column) => column.key === `previous_${metricKey}`),
        changeColumn: columns.find((column) => column.key === `change_${metricKey}`),
        percentColumn: columns.find((column) => column.key === `changePercent_${metricKey}`),
      };
    });

  if (metrics.length === 0) return null;

  return (
    <section className="space-y-3 border-t pt-5" aria-label={title}>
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
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {metrics.map(({ key, currentColumn, previousColumn, changeColumn, percentColumn }) => {
          const change = Number(comparisonRow[changeColumn?.key ?? '']);
          const positive = change > 0;
          const negative = change < 0;
          const TrendIcon = positive ? ArrowUpRight : negative ? ArrowDownRight : Minus;
          const trendClass = positive
            ? 'text-emerald-600'
            : negative
              ? 'text-rose-600'
              : 'text-muted-foreground';

          return (
            <Card key={key} className="gap-3 rounded-lg py-4 shadow-none">
              <CardHeader className="px-4 pb-0">
                <CardTitle className="text-sm">{currentColumn.label.split(' (')[0]}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 px-4">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-muted-foreground">{periods.current.label}</p>
                    <p className="text-lg font-semibold">
                      {currentColumn.render
                        ? currentColumn.render(comparisonRow[currentColumn.key], comparisonRow)
                        : String(comparisonRow[currentColumn.key] ?? '-')}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">{periods.previous.label}</p>
                    <p className="text-lg font-semibold">
                      {previousColumn?.render
                        ? previousColumn.render(comparisonRow[previousColumn.key], comparisonRow)
                        : String(comparisonRow[previousColumn?.key ?? ''] ?? '-')}
                    </p>
                  </div>
                </div>
                <div className={`flex items-center gap-1 text-sm font-medium ${trendClass}`}>
                  <TrendIcon className="size-4" aria-hidden="true" />
                  <span>
                    {changeColumn?.render
                      ? changeColumn.render(comparisonRow[changeColumn.key], comparisonRow)
                      : '-'}
                  </span>
                  <span className="ml-auto">
                    {percentColumn?.render
                      ? percentColumn.render(comparisonRow[percentColumn.key], comparisonRow)
                      : '-'}
                  </span>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
