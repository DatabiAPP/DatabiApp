'use client';

import type { ReactNode } from 'react';
import { AlertCircle, Clipboard, FileText, SearchX } from 'lucide-react';
import { DataPagination } from '@/components/dataPagination';
import DataTable from '@/components/tableViewer/DataTable';
import { TableState } from '@/components/tableState';
import type { TableColumn } from '@/types/tableViewer';
import type { ReportSummary } from '@/api/reportServices';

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

function isNumericColumn(column: TableColumn): boolean {
  return ['number', 'numeric', 'decimal', 'integer'].includes(column.type?.toLowerCase() ?? '');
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
  });
  const summaryRow = summary
    ? columns.reduce<Record<string, unknown>>(
        (row, column) => {
          const labelColumn = columns.find((candidate) => !isNumericColumn(candidate));
          if (column.key === labelColumn?.key) {
            row[column.key] = summary.label;
          } else if (column.key in summary.values) {
            row[column.key] = summary.values[column.key];
          } else {
            row[column.key] = '-';
          }
          return row;
        },
        { rowType: 'summary' }
      )
    : null;
  const tableRows = currentPage === 1 && summaryRow ? [summaryRow, ...rows] : rows;

  return (
    <>
      {stateContent ? (
        <TableState icon={stateContent.icon} text={stateContent.text} />
      ) : (
        <>
          <DataTable
            columns={columns}
            data={tableRows}
            loading={loading}
            loadingMode="spinner"
            emptyText={emptyText}
            loadingText={loadingText}
            boolLabels={boolLabels}
            skeletonRows={50}
            fillEmptyRows={false}
            fitContent
            stickyHeader
            enableSorting
            sortData={false}
            sortStringColumns
            sortLabels={sortLabels}
            sortStates={sortStates}
            persistentSortKeys={persistentSortKeys}
            onSortColumnChange={onSortColumnChange}
          />
        </>
      )}

      {totalPages > 0 && (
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
      )}
    </>
  );
}
