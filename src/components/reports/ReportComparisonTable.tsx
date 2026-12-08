'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { DataPagination } from '@/components/dataPagination';
import { TableState } from '@/components/tableState';
import { Spinner } from '@/components/ui/spinner';
import type { TableColumn } from '@/types/tableViewer';
import { toSentenceCase } from '@/lib/utils';

const COMPARISON_PAGE_SIZE = 50;

interface ReportComparisonTableProps {
  columns: TableColumn[];
  rows: Record<string, unknown>[];
  loading?: boolean;
  loadingText?: string;
  printMode?: boolean;
  boolLabels: { true: string; false: string };
  pagination: {
    ariaLabel: string;
    previousText: string;
    nextText: string;
    goToPageText: string;
  };
}

export default function ReportComparisonTable({
  columns,
  rows,
  loading = false,
  loadingText = '',
  printMode = false,
  boolLabels,
  pagination,
}: ReportComparisonTableProps) {
  const [currentPage, setCurrentPage] = useState(1);
  const totalPages = Math.ceil(rows.length / COMPARISON_PAGE_SIZE);
  const visibleRows = printMode
    ? rows
    : rows.slice((currentPage - 1) * COMPARISON_PAGE_SIZE, currentPage * COMPARISON_PAGE_SIZE);

  useEffect(() => {
    setCurrentPage(1);
  }, [rows]);

  if (loading) {
    return (
      <TableState icon={<Spinner className="size-8 text-muted-foreground" />} text={loadingText} />
    );
  }
  if (rows.length === 0) return null;
  void boolLabels;

  const tableMinWidth = Math.max(columns.length * 130, 960);
  const getStickyStyle = (column: TableColumn): CSSProperties | undefined => {
    if (column.key === 'comparisonLabel') {
      return {
        position: 'sticky',
        left: 0,
        minWidth: '12rem',
        width: '12rem',
        zIndex: 2,
      };
    }
    if (column.key === 'currency') {
      return {
        position: 'sticky',
        left: '12rem',
        minWidth: '5rem',
        width: '5rem',
        zIndex: 2,
      };
    }
    return undefined;
  };

  return (
    <section
      aria-label="Detalle de comparación"
      className="flex min-h-0 min-w-0 max-w-full flex-1 flex-col space-y-2"
    >
      <div className="min-h-0 w-full min-w-0 max-w-full flex-1 overflow-auto rounded-lg border">
        <table
          className="w-full min-w-full border-collapse text-xs"
          style={{ minWidth: `${tableMinWidth}px`, width: '100%' }}
        >
          <thead className="sticky top-0 z-10 bg-card">
            <tr className="border-b">
              {columns.map((column) => (
                <th
                  key={column.key}
                  className="h-9 whitespace-nowrap px-1.5 text-left align-middle font-medium"
                  style={{ ...getStickyStyle(column), backgroundColor: 'var(--card)' }}
                >
                  {toSentenceCase(column.label)}
                  {column.headerAdornment && <span className="print:hidden"> {column.headerAdornment}</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row, rowIndex) => (
              <tr key={`${String(row.comparisonLabel)}-${rowIndex}`} className="border-b">
                {columns.map((column) => {
                  const value = Number(row[column.key]);
                  const isChangeColumn =
                    column.key.startsWith('change_') || column.key.startsWith('changePercent_');
                  const changeClass =
                    isChangeColumn && Number.isFinite(value)
                      ? value > 0
                        ? 'text-emerald-600'
                        : value < 0
                          ? 'text-rose-600'
                          : 'text-muted-foreground'
                      : '';

                  return (
                    <td
                      key={column.key}
                      className={`whitespace-nowrap p-1.5 align-middle ${
                        column.type === 'number' ? 'text-right tabular-nums' : ''
                      } ${
                        column.key.startsWith('current_')
                          ? 'font-semibold'
                          : column.key.startsWith('previous_')
                            ? 'text-muted-foreground'
                            : ''
                      } ${changeClass}`}
                      style={{
                        ...getStickyStyle(column),
                        backgroundColor: 'var(--card)',
                      }}
                    >
                      {column.render
                        ? column.render(row[column.key], row)
                        : String(row[column.key] ?? '-')}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!printMode && (
        <DataPagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          ariaLabel={pagination.ariaLabel}
          previousText={pagination.previousText}
          nextText={pagination.nextText}
          goToPageText={pagination.goToPageText}
        />
      )}
    </section>
  );
}
