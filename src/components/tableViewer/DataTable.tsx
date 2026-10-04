'use client';

import React, { useMemo, useState } from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { TableState } from '@/components/tableState';
import {
  AlertCircle,
  ArrowDown10,
  ArrowDownAZ,
  CalendarArrowDown,
  CalendarArrowUp,
  CalendarDays,
  ArrowUp10,
  ArrowUpAZ,
  ArrowUpDown,
  Database,
  Eye,
} from 'lucide-react';
import type { TableColumn } from '@/types/tableViewer';
import { formatDateDDMMYYYY, getDateTimestamp } from '@/utils/dateFormatting';

type TableSortState = { key: string; direction: 'asc' | 'desc' };

interface DataTableProps {
  columns: TableColumn[];
  data: Record<string, unknown>[];
  loading?: boolean;
  emptyText: string;
  loadingText: string;
  errorText?: string;
  boolLabels: { true: string; false: string };
  skeletonRows?: number;
  onRowDetail?: (row: Record<string, unknown>) => void;
  rowDetailTooltip?: string;
  stickyHeader?: boolean;
  summaryRow?: Record<string, unknown>;
  summaryRows?: Record<string, unknown>[];
  fillEmptyRows?: boolean;
  loadingMode?: 'auto' | 'skeleton' | 'spinner';
  fitContent?: boolean;
  stableLayout?: boolean;
  enableSorting?: boolean;
  sortData?: boolean;
  sortStringColumns?: boolean;
  sortLabels?: {
    ascending: string;
    descending: string;
    unsorted: string;
  };
  sortState?: TableSortState | null;
  sortStates?: TableSortState[];
  persistentSortKeys?: string[];
  stickyColumnKeys?: string[];
  onSortChange?: (sortState: TableSortState | null) => void;
  onSortColumnChange?: (key: string, direction: 'asc' | 'desc' | null) => void;
}

/**
 * Formatea el valor de una celda para mostrar.
 */
function formatCellValue(
  value: unknown,
  boolLabels: { true: string; false: string },
  columnType = ''
): string {
  if (value === null || value === undefined) return '-';

  if (columnType.toLowerCase().includes('date') || value instanceof Date) {
    if (typeof value === 'string' || typeof value === 'number' || value instanceof Date) {
      return formatDateDDMMYYYY(value);
    }
  }

  if (typeof value === 'boolean') {
    return value ? boolLabels.true : boolLabels.false;
  }

  if (typeof value === 'number' || typeof value === 'string') {
    return String(value);
  }

  if (Array.isArray(value)) {
    return value.map((item) => formatCellValue(item, boolLabels, columnType)).join(', ');
  }

  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if ('value' in record && Object.keys(record).length === 1) {
      return formatCellValue(record.value, boolLabels, columnType);
    }

    if ('name' in record && typeof record.name === 'string') {
      return record.name;
    }

    return JSON.stringify(value);
  }

  return String(value);
}

function getCellValue(row: Record<string, unknown>, key: string): unknown {
  if (key in row) return row[key];

  const virtualParams = row.virtualParams;
  if (virtualParams && typeof virtualParams === 'object' && !Array.isArray(virtualParams)) {
    return (virtualParams as Record<string, unknown>)[key];
  }

  return undefined;
}

function getColumnType(column: TableColumn): string {
  return column.type?.toLowerCase() ?? '';
}

function isSortableColumn(column: TableColumn): boolean {
  const type = getColumnType(column);
  return (
    type.includes('numeric') ||
    type.includes('date') ||
    ['number', 'decimal', 'integer'].includes(type)
  );
}

function isNumericColumn(column: TableColumn): boolean {
  const type = getColumnType(column);
  return type.includes('numeric') || ['number', 'decimal', 'integer'].includes(type);
}

function isDateColumn(column: TableColumn): boolean {
  return getColumnType(column).includes('date');
}

function isStringColumn(column: TableColumn): boolean {
  return !isSortableColumn(column) && !['boolean', 'bool'].includes(getColumnType(column));
}

function DataTable({
  columns,
  data,
  loading = false,
  emptyText,
  loadingText,
  errorText,
  boolLabels,
  skeletonRows = 0,
  onRowDetail,
  rowDetailTooltip = 'Ver detalle del registro',
  stickyHeader = true,
  summaryRow,
  summaryRows = [],
  fillEmptyRows = true,
  loadingMode = 'auto',
  fitContent = false,
  stableLayout = false,
  enableSorting = false,
  sortData = true,
  sortStringColumns = false,
  sortLabels = {
    ascending: 'Orden ascendente',
    descending: 'Orden descendente',
    unsorted: 'Ordenar columna',
  },
  sortState: controlledSortState,
  sortStates = [],
  persistentSortKeys = [],
  stickyColumnKeys = [],
  onSortChange,
  onSortColumnChange,
}: DataTableProps) {
  const [internalSortState, setInternalSortState] = useState<{
    key: string;
    direction: 'asc' | 'desc';
  } | null>(null);
  const sortState = controlledSortState === undefined ? internalSortState : controlledSortState;

  const sortedData = useMemo(() => {
    if (!sortData || !enableSorting || !sortState) return data;

    const sortColumn = columns.find((column) => column.key === sortState.key);
    return [...data].sort((left, right) => {
      if (sortColumn && isDateColumn(sortColumn)) {
        const leftValue = getDateTimestamp(
          getCellValue(left, sortState.key) as Date | string | number
        );
        const rightValue = getDateTimestamp(
          getCellValue(right, sortState.key) as Date | string | number
        );
        const leftIsInvalid = leftValue === null;
        const rightIsInvalid = rightValue === null;

        if (leftIsInvalid && rightIsInvalid) return 0;
        if (leftIsInvalid) return 1;
        if (rightIsInvalid) return -1;

        const result = leftValue - rightValue;
        return sortState.direction === 'asc' ? result : -result;
      }

      if (sortStringColumns && sortColumn && isStringColumn(sortColumn)) {
        const result = String(getCellValue(left, sortState.key) ?? '').localeCompare(
          String(getCellValue(right, sortState.key) ?? ''),
          undefined,
          { numeric: true, sensitivity: 'base' }
        );
        return sortState.direction === 'asc' ? result : -result;
      }

      const leftValue = Number(getCellValue(left, sortState.key));
      const rightValue = Number(getCellValue(right, sortState.key));
      const leftIsInvalid = Number.isNaN(leftValue);
      const rightIsInvalid = Number.isNaN(rightValue);

      if (leftIsInvalid && rightIsInvalid) return 0;
      if (leftIsInvalid) return 1;
      if (rightIsInvalid) return -1;

      const result = leftValue - rightValue;
      return sortState.direction === 'asc' ? result : -result;
    });
  }, [columns, data, enableSorting, sortData, sortState, sortStringColumns]);

  const handleSort = (column: TableColumn) => {
    if (
      !enableSorting ||
      (!isSortableColumn(column) && !(sortStringColumns && isStringColumn(column)))
    ) {
      return;
    }

    const nextSortState: { key: string; direction: 'asc' | 'desc' } | null = (() => {
      const current = sortStates.find((state) => state.key === column.key) ?? sortState;
      if (!current || current.key !== column.key) {
        return { key: column.key, direction: 'asc' };
      }
      if (current.direction === 'asc') {
        return { key: column.key, direction: 'desc' };
      }
      if (persistentSortKeys.includes(column.key)) {
        return { key: column.key, direction: 'asc' };
      }
      return null;
    })();

    if (onSortColumnChange) {
      onSortColumnChange(column.key, nextSortState?.direction ?? null);
    } else if (onSortChange) {
      onSortChange(nextSortState);
    } else {
      setInternalSortState(nextSortState);
    }
  };

  const getStickyColumnClass = (columnKey: string) => {
    const stickyIndex = stickyColumnKeys.indexOf(columnKey);
    if (stickyIndex < 0) return '';
    if (stickyIndex === 0) {
      return 'sticky left-0 z-20 w-64 min-w-64 bg-card shadow-[2px_0_0_var(--border)]';
    }
    return 'sticky left-64 z-20 w-24 min-w-24 bg-card shadow-[2px_0_0_var(--border)]';
  };
  // Función reutilizable para manejar detalle de fila
  const handleRowDetailClick = React.useCallback(
    (e: React.MouseEvent, row: Record<string, unknown>) => {
      e.stopPropagation();
      onRowDetail?.(row);
    },
    [onRowDetail]
  );
  // Primera carga: mostrar estado de carga con ícono
  if (loading && (columns.length === 0 || loadingMode === 'spinner')) {
    return (
      <TableState icon={<Spinner className="size-8 text-muted-foreground" />} text={loadingText} />
    );
  }

  // Mostrar error si existe
  if (errorText) {
    return <TableState icon={<AlertCircle />} text={errorText} />;
  }

  // Sin datos después de cargar (solo si no estamos cargando)
  if (!loading && data.length === 0 && columns.length > 0) {
    return <TableState text={emptyText} icon={<Database />} />;
  }

  return (
    <Table
      className={
        [
          fitContent ? 'h-auto' : '',
          stableLayout ? 'table-fixed min-w-max' : '',
          stickyColumnKeys.length > 0 ? 'min-w-max' : '',
        ]
          .filter(Boolean)
          .join(' ') || undefined
      }
    >
      {stableLayout && (
        <colgroup>
          {columns.map((column) => (
            <col
              key={column.key}
              style={{
                width: isNumericColumn(column)
                  ? '11rem'
                  : isDateColumn(column)
                    ? '10rem'
                    : '12rem',
              }}
            />
          ))}
          {onRowDetail && <col style={{ width: '3rem' }} />}
        </colgroup>
      )}
      <TableHeader
        className={
          stickyHeader ? '[&_th]:sticky [&_th]:top-0 [&_th]:z-10 [&_th]:bg-card' : undefined
        }
      >
        <TableRow>
          {loading && columns.length === 0
            ? // Skeleton headers durante primera carga
              Array.from({ length: 5 }).map((_, i) => (
                <TableHead key={`skeleton-head-${i}`}>
                  <Skeleton className="h-4 w-20" />
                </TableHead>
              ))
            : columns.map((col) => {
                const sortable =
                  enableSorting &&
                  (isSortableColumn(col) || (sortStringColumns && isStringColumn(col)));
                const sortDirection =
                  sortStates.find((state) => state.key === col.key)?.direction ??
                  (sortState?.key === col.key ? sortState.direction : null);
                const numeric = isNumericColumn(col);
                const date = isDateColumn(col);

                return (
                  <TableHead
                    key={col.key}
                    className={`${getStickyColumnClass(col.key)} ${
                      sortDirection ? 'bg-primary/10 text-primary' : ''
                    }`}
                  >
                    {loading ? (
                      <Skeleton className="h-4 w-20" />
                    ) : sortable ? (
                      <button
                        type="button"
                        className="inline-flex items-center gap-2 font-medium hover:text-primary"
                        onClick={() => handleSort(col)}
                        aria-label={
                          sortDirection === 'asc'
                            ? `${col.label}: ${sortLabels.descending}`
                            : sortDirection === 'desc'
                              ? `${col.label}: ${
                                  persistentSortKeys.includes(col.key)
                                    ? sortLabels.ascending
                                    : sortLabels.unsorted
                                }`
                              : `${col.label}: ${sortLabels.ascending}`
                        }
                      >
                        {col.label}
                        {sortDirection === 'asc' ? (
                          date ? (
                            <CalendarArrowUp className="size-4" aria-hidden="true" />
                          ) : numeric ? (
                            <ArrowUp10 className="size-4" aria-hidden="true" />
                          ) : (
                            <ArrowDownAZ className="size-4" aria-hidden="true" />
                          )
                        ) : sortDirection === 'desc' ? (
                          date ? (
                            <CalendarArrowDown className="size-4" aria-hidden="true" />
                          ) : numeric ? (
                            <ArrowDown10 className="size-4" aria-hidden="true" />
                          ) : (
                            <ArrowUpAZ className="size-4" aria-hidden="true" />
                          )
                        ) : date ? (
                          <CalendarDays className="size-4" aria-hidden="true" />
                        ) : (
                          <ArrowUpDown className="size-4" aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      col.label
                    )}
                  </TableHead>
                );
              })}
          {onRowDetail && <TableHead className="w-10 text-center">Acciones</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {loading ? (
          Array.from({ length: skeletonRows }).map((_, rowIdx) => (
            <TableRow key={`skeleton-${rowIdx}`}>
              {columns.map((col) => (
                <TableCell
                  key={col.key}
                  className={isNumericColumn(col) ? 'text-right' : undefined}
                >
                  <Skeleton className="h-5 w-full" />
                </TableCell>
              ))}
              {onRowDetail && <TableCell className="w-10" />}
            </TableRow>
          ))
        ) : (
          <>
            {(() => {
              const stickyRows = [...summaryRows, ...(summaryRow ? [summaryRow] : [])];
              return [...stickyRows, ...sortedData].map((row, rowIdx) => {
                const summaryIndex = row.rowType === 'summary' ? stickyRows.indexOf(row) : -1;
                const isSummaryRow = row.rowType === 'summary';
                const firstNumericIndex = columns.findIndex((column) => isNumericColumn(column));
                const summarySpan =
                  firstNumericIndex >= 0 ? firstNumericIndex : Math.max(columns.length, 1);
                const summaryLabel =
                  columns.find(
                    (column) =>
                      column.key !== 'currency' &&
                      !isNumericColumn(column) &&
                      getCellValue(row, column.key) !== '-'
                  )?.key ?? columns.find((column) => column.key !== 'currency')?.key;
                return (
                  <TableRow
                    key={row.rowType === 'summary' ? `summary-row-${rowIdx}` : `data-row-${rowIdx}`}
                    className={[
                      row.rowType === 'summary'
                        ? 'sticky z-[9] bg-card font-normal shadow-[0_-4px_0_var(--card),0_2px_0_var(--border)] [&>td]:bg-card'
                        : '',
                      row.rowType === 'subtotal' ? 'font-semibold border-t-2 bg-muted/40' : '',
                      onRowDetail
                        ? 'cursor-pointer hover:bg-primary/10 transition-colors'
                        : 'transition-colors',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={
                      summaryIndex >= 0 ? { top: `${2.5 + summaryIndex * 2.5}rem` } : undefined
                    }
                    onClick={onRowDetail ? () => onRowDetail(row) : undefined}
                  >
                    {columns.map((col, columnIndex) => {
                      if (isSummaryRow && columnIndex < summarySpan) {
                        if (columnIndex > 0) return null;
                        return (
                          <TableCell
                            key={col.key}
                            colSpan={summarySpan}
                            className={`font-semibold ${getStickyColumnClass(col.key)}`}
                          >
                            {summaryLabel
                              ? formatCellValue(
                                  getCellValue(row, summaryLabel),
                                  boolLabels,
                                  columns.find((column) => column.key === summaryLabel)?.type
                                )
                              : formatCellValue(
                                  getCellValue(row, 'currency'),
                                  boolLabels,
                                  'string'
                                )}
                          </TableCell>
                        );
                      }
                      return (
                        <TableCell
                          key={col.key}
                          className={`${isNumericColumn(col) ? 'text-right' : ''} ${getStickyColumnClass(col.key)}`}
                        >
                          {col.render
                            ? col.render(getCellValue(row, col.key), row)
                            : formatCellValue(getCellValue(row, col.key), boolLabels, col.type)}
                        </TableCell>
                      );
                    })}
                    {onRowDetail && (
                      <TableCell className="w-10 p-2" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={(e) => handleRowDetailClick(e, row)}
                          className="p-1 rounded hover:bg-primary/20 transition-colors text-primary"
                          aria-label={rowDetailTooltip}
                        >
                          <Eye className="size-5" />
                        </button>
                      </TableCell>
                    )}
                  </TableRow>
                );
              });
            })()}

            {fillEmptyRows && columns.length > 0 && sortedData.length < skeletonRows ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length + (onRowDetail ? 1 : 0)}
                  className="p-0 border-0"
                >
                  <div style={{ height: `${(skeletonRows - sortedData.length) * 37}px` }} />
                </TableCell>
              </TableRow>
            ) : null}
          </>
        )}
      </TableBody>
    </Table>
  );
}

export default React.memo(DataTable);
