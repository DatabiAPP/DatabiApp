'use client';

import ReportComparisonTable from '@/components/reports/ReportComparisonTable';
import ReportComparisonTotals from '@/components/reports/ReportComparisonTotals';
import type { TableColumn } from '@/types/tableViewer';

interface ReportComparisonProps {
  title: string;
  columns: TableColumn[];
  rows: Record<string, unknown>[];
  periods: {
    current: { label: string; range: string };
    previous: { label: string; range: string };
  } | null;
  boolLabels: { true: string; false: string };
  pagination: {
    ariaLabel: string;
    previousText: string;
    nextText: string;
    goToPageText: string;
  };
  currencyLabel: string;
}

export default function ReportComparison({
  title,
  columns,
  rows,
  periods,
  boolLabels,
  pagination,
  currencyLabel,
}: ReportComparisonProps) {
  const totalRows = rows.filter((row) => row.comparisonType === 'total');
  const detailRows = rows.filter((row) => row.comparisonType === 'row');

  if (totalRows.length === 0 || !periods) return null;

  return (
    <section
      className="relative z-0 grid shrink-0 items-start gap-4 bg-card lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)]"
      aria-label={title}
    >
      <ReportComparisonTotals
        title={title}
        columns={columns}
        rows={totalRows}
        currencyLabel={currencyLabel}
        periods={periods}
      />
      <ReportComparisonTable
        columns={columns}
        rows={detailRows}
        boolLabels={boolLabels}
        pagination={pagination}
      />
    </section>
  );
}
