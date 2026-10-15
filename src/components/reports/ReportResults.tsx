'use client';

import type { ReactNode } from 'react';
import { AlertCircle, Clipboard, FileText, SearchX } from 'lucide-react';
import { DataPagination } from '@/components/dataPagination';
import DataTable from '@/components/tableViewer/DataTable';
import { TableState } from '@/components/tableState';
import { Spinner } from '@/components/ui/spinner';
import type { TableColumn } from '@/types/tableViewer';
import type { ReportSummary } from '@/api/reportServices';
import { buildSummaryRows } from '@/components/reports/reportViewUtils';

interface ReportResultsProps {
  error: string | null;
  selected: boolean;
  hasDateError: boolean;
  rowCount: number;
  filteredRowCount: number;
  columns: TableColumn[];
  rows: Record<string, unknown>[];
  summary: ReportSummary | null;
  loading: boolean;
  emptyText: string;
  initialStateText: string;
  loadingText: string;
  boolLabels: { true: string; false: string };
  sortLabels: {
    ascending: string;
    descending: string;
    unsorted: string;
  };
  sortStates: { key: string; direction: 'asc' | 'desc' }[];
  persistentSortKeys: string[];
  onSortColumnChange: (key: string, direction: 'asc' | 'desc' | null) => void;
  currentPage: number;
  totalPages: number;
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
  loadingText,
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
  | 'loadingText'
>): { icon: ReactNode; text: string } | null {
  if (loading) return { icon: <Spinner className="size-8 text-muted-foreground" />, text: loadingText };
  if (error) return { icon: <AlertCircle />, text: error };
  if (!selected) return { icon: <Clipboard />, text: initialStateText };
  if (hasDateError || (!loading && (rowCount === 0 || filteredRowCount === 0))) {
    return { icon: hasDateError ? <FileText /> : <SearchX />, text: emptyText };
  }
  return null;
}

export default function ReportResults({
  error,
  selected,
  hasDateError,
  rowCount,
  filteredRowCount,
  columns,
  rows,
  summary,
  loading,
  emptyText,
  initialStateText,
  loadingText,
  boolLabels,
  sortLabels,
  sortStates,
  persistentSortKeys,
  onSortColumnChange,
  currentPage,
  totalPages,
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
    loadingText,
  });
  const summaryRows = buildSummaryRows(columns, summary);

  return (
    <div className="flex min-h-0 flex-1 flex-col" aria-busy={loading}>
      {stateContent ? (
        <TableState
          icon={stateContent.icon}
          text={stateContent.text}
          className="min-h-0 flex-1"
        />
      ) : (
        <div className="min-h-0 flex-1 overflow-auto">
          <DataTable
            columns={columns}
            data={rows}
            loading={loading}
            loadingMode="spinner"
            emptyText={emptyText}
            loadingText={loadingText}
            boolLabels={boolLabels}
            skeletonRows={50}
            fillEmptyRows={false}
            fitContent
            stableLayout
            stickyHeader
            summaryRows={summaryRows}
            enableSorting
            sortData={false}
            sortStringColumns
            sortLabels={sortLabels}
            sortStates={sortStates}
            persistentSortKeys={persistentSortKeys}
            onSortColumnChange={onSortColumnChange}
          />
        </div>
      )}

      {!loading && totalPages > 0 && (
        <div className="shrink-0">
          <DataPagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={onPageChange}
            ariaLabel={pagination.ariaLabel}
            previousText={pagination.previousText}
            nextText={pagination.nextText}
            goToPageText={pagination.goToPageText}
            disabled={loading}
          />
        </div>
      )}
    </div>
  );
}
