'use client';

import { memo, useMemo, type ReactNode } from 'react';
import { AlertCircle, Clipboard, FileText, SearchX } from 'lucide-react';
import DataViewer from '@/components/tableViewer/DataViewer';
import { TableState } from '@/components/tableState';
import type { TableColumn } from '@/types/tableViewer';
import type { ReportSummary } from '@/api/reportServices';
import { buildSummaryRows, type ReportTotalKind } from '@/components/reports/reportViewUtils';

interface ReportResultsProps {
  error: string | null;
  selected: boolean;
  hasDateError: boolean;
  rowCount: number;
  filteredRowCount: number;
  columns: TableColumn[];
  layoutKey: string;
  rows: Record<string, unknown>[];
  summary: ReportSummary | null;
  visibleTotals?: readonly ReportTotalKind[];
  loading: boolean;
  emptyText: string;
  initialStateText: string;
  loadingText: string;
  resultsCountText: (count: number) => string;
  boolLabels: { true: string; false: string };
  sortLabels: {
    ascending: string;
    descending: string;
    unsorted: string;
  };
  sortStates: { key: string; direction: 'asc' | 'desc' }[];
  persistentSortKeys: string[];
  onSortColumnChange: (key: string, direction: 'asc' | 'desc' | null) => void;
  enableSorting?: boolean;
  currentPage: number;
  totalPages: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  pagination: {
    ariaLabel: string;
    previousText: string;
    nextText: string;
    goToPageText: string;
  };
}

function getStateContent({
  error,
  selected,
  hasDateError,
  loading,
  rowCount,
  filteredRowCount,
  emptyText,
  initialStateText,
}: Pick<
  ReportResultsProps,
  | 'error'
  | 'selected'
  | 'hasDateError'
  | 'loading'
  | 'rowCount'
  | 'filteredRowCount'
  | 'emptyText'
  | 'initialStateText'
>): { icon: ReactNode; text: string } | null {
  if (loading) {
    return null;
  }
  if (error) return { icon: <AlertCircle />, text: error };
  if (!selected) return { icon: <Clipboard />, text: initialStateText };
  if (hasDateError || rowCount === 0 || filteredRowCount === 0) {
    return { icon: hasDateError ? <FileText /> : <SearchX />, text: emptyText };
  }
  return null;
}

function ReportResults({
  error,
  selected,
  hasDateError,
  rowCount,
  filteredRowCount,
  columns,
  layoutKey,
  rows,
  summary,
  visibleTotals,
  loading,
  emptyText,
  initialStateText,
  loadingText,
  resultsCountText,
  boolLabels,
  sortLabels,
  sortStates,
  persistentSortKeys,
  onSortColumnChange,
  enableSorting = true,
  currentPage,
  totalPages,
  pageSize,
  onPageChange,
  pagination,
}: ReportResultsProps) {
  const stateContent = getStateContent({
    error,
    selected,
    hasDateError,
    loading,
    rowCount,
    filteredRowCount,
    emptyText,
    initialStateText,
  });
  const summaryRows = useMemo(
    () => loading ? [] : buildSummaryRows(columns, summary, visibleTotals),
    [loading, columns, summary, visibleTotals]
  );
  const displayRows = useMemo(() => (loading ? [] : rows), [loading, rows]);
  const statusText = loading
    ? loadingText
    : stateContent?.text ?? resultsCountText(filteredRowCount);

  return (
    <>
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {statusText}
      </p>
      <DataViewer
        stateContent={stateContent ? (
          <TableState
            icon={stateContent.icon}
            text={stateContent.text}
            className="min-h-0 flex-1"
          />
        ) : undefined}
        columns={columns}
        layoutKey={layoutKey}
        data={displayRows}
        pageSize={pageSize}
        totalItems={filteredRowCount}
        loading={loading}
        emptyText={emptyText}
        loadingText={loadingText}
        boolLabels={boolLabels}
        stickyHeader
        summaryRows={summaryRows}
        enableSorting={enableSorting}
        sortData={false}
        sortStringColumns
        sortLabels={sortLabels}
        sortStates={sortStates}
        persistentSortKeys={persistentSortKeys}
        onSortColumnChange={loading ? undefined : onSortColumnChange}
        pagination={{ ...pagination, currentPage, totalPages, onPageChange }}
      />
    </>
  );
}

export default memo(ReportResults);
