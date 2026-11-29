'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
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
  Info,
} from 'lucide-react';
import type { TableColumn } from '@/types/tableViewer';
import { formatDateDDMMYYYY, getDateTimestamp } from '@/utils/dateFormatting';
import { isNumericParameterType } from '@ikxvxn/databi-sharedtypes';
import { getLocaleTexts } from '@/i18n';
import { toSentenceCase } from '@/lib/utils';
import { useDynamicPageSize } from '@/hooks/useDynamicPageSize';

type TableSortState = { key: string; direction: 'asc' | 'desc' };

const MIN_COLUMN_WIDTH = 80;
const ACTION_COLUMN_WIDTH = 48;
const EMPTY_ROWS: Record<string, unknown>[] = [];
const EMPTY_COLUMN_KEYS: string[] = [];
const EMPTY_SORT_STATES: TableSortState[] = [];
const DEFAULT_SORT_LABELS = {
  ascending: getLocaleTexts().common.ariaLabels.sortAscending,
  descending: getLocaleTexts().common.ariaLabels.sortDescending,
  unsorted: getLocaleTexts().common.ariaLabels.sortUnsorted,
};

interface ColumnLayoutWidths {
  fittedWidths: Record<string, number>;
  baseWidths: Record<string, number>;
}

interface DataTableProps {
  columns: TableColumn[];
  data: Record<string, unknown>[];
  loading?: boolean;
  emptyText: string;
  loadingText: string;
  errorText?: string;
  boolLabels: { true: string; false: string };
  pageSize: number;
  totalItems: number;
  onRowDetail?: (row: Record<string, unknown>) => void;
  rowDetailTooltip?: string;
  stickyHeader?: boolean;
  summaryRows?: Record<string, unknown>[];
  fitContent?: boolean;
  contentSized?: boolean;
  fitColumnWidths?: boolean;
  layoutKey?: string;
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

/** Lee campos directos o virtuales sin modificar la fila. */
function getCellValue(row: Record<string, unknown>, key: string): unknown {
  if (key in row) return row[key];

  const virtualParams = row.virtualParams;
  if (virtualParams && typeof virtualParams === 'object' && !Array.isArray(virtualParams)) {
    return (virtualParams as Record<string, unknown>)[key];
  }

  return undefined;
}

/** Normaliza el tipo del catalogo para decidir formato y ordenacion. */
function getColumnType(column: TableColumn): string {
  return column.type?.toLowerCase() ?? '';
}

/** Fechas y medidas admiten ordenacion; el texto se habilita explicitamente por separado. */
function isSortableColumn(column: TableColumn): boolean {
  return isNumericColumn(column) || isDateColumn(column);
}

/** Usa la clasificacion numerica compartida con los reportes. */
function isNumericColumn(column: TableColumn): boolean {
  return isNumericParameterType(getColumnType(column));
}

/** Reconoce los tipos de fecha configurados en el catalogo. */
function isDateColumn(column: TableColumn): boolean {
  return getColumnType(column).includes('date');
}

/** Excluye medidas, fechas y booleanos del orden textual. */
function isStringColumn(column: TableColumn): boolean {
  return !isSortableColumn(column) && !['boolean', 'bool'].includes(getColumnType(column));
}

/** Compara numeros o timestamps; los valores invalidos permanecen al final en ambos sentidos. */
function compareOrderedValues(left: number | null, right: number | null, direction: TableSortState['direction']): number {
  const leftInvalid = left === null || Number.isNaN(left);
  const rightInvalid = right === null || Number.isNaN(right);
  if (leftInvalid && rightInvalid) return 0;
  if (leftInvalid) return 1;
  if (rightInvalid) return -1;
  const result = left! - right!;
  return direction === 'asc' ? result : -result;
}

function getSampleValueLength(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return value.trim().length || null;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value).length;
  }
  if (value instanceof Date) return 10;
  if (Array.isArray(value)) return value.length === 0 ? null : Math.min(48, value.length * 12);
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (typeof record.name === 'string') return record.name.length;
    if (Object.keys(record).length === 1) return getSampleValueLength(record.value);
    return 36;
  }
  return null;
}

function getBaseColumnWidth(column: TableColumn): number {
  const type = getColumnType(column);
  if (isDateColumn(column)) return 168;
  if (isNumericColumn(column)) return 144;
  if (['boolean', 'bool'].includes(type)) return 112;
  if (['json', 'object', 'array', 'binary', 'blob', 'geometry', 'geography', 'geolocation']
    .some((otherType) => type.includes(otherType))) return 96;
  return 256;
}

function renderCellValue(
  column: TableColumn,
  row: Record<string, unknown>,
  boolLabels: { true: string; false: string }
): React.ReactNode {
  const value = getCellValue(row, column.key);
  return column.render ? column.render(value, row) : formatCellValue(value, boolLabels, column.type);
}

const TruncatedCellContent = React.memo(function TruncatedCellContent({
  children,
  focusable = true,
}: {
  children: React.ReactNode;
  focusable?: boolean;
}) {
  const triggerRef = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);

  return (
    <Tooltip
      open={open}
      onOpenChange={(nextOpen) => {
        const trigger = triggerRef.current;
        setOpen(Boolean(nextOpen && trigger && trigger.scrollWidth > trigger.clientWidth));
      }}
    >
      <TooltipTrigger asChild>
        <span
          ref={triggerRef}
          tabIndex={focusable ? 0 : undefined}
          className="block min-w-0 truncate leading-5 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {children}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-[min(32rem,calc(100vw-2rem))] whitespace-normal break-words">
        {children}
      </TooltipContent>
    </Tooltip>
  );
});

function calculateColumnWidths(
  columns: TableColumn[],
  rows: Record<string, unknown>[],
  boolLabels: { true: string; false: string },
  generalTotals: Record<string, unknown>[]
): ColumnLayoutWidths {
  const fittedWidths: Record<string, number> = {};
  const baseWidths: Record<string, number> = {};
  const sampleLimit = Math.min(rows.length, 32);
  const totals = [...generalTotals, ...rows.filter((row) => row.rowType === 'summary')];
  for (const column of columns) {
    const baseWidth = getBaseColumnWidth(column);
    const headerWidth = Math.min(320, Math.max(
      MIN_COLUMN_WIDTH,
      (column.label.length + 3) * 7.2 + 48 + (column.logicalExpression || column.description ? 20 : 0)
    ));
    let totalLength = 0;
    let sampledValues = 0;
    for (let index = 0; index < sampleLimit; index += 1) {
      const rawValue = getCellValue(rows[index], column.key);
      if (rawValue === null || rawValue === undefined || (typeof rawValue === 'string' && !rawValue.trim())) continue;
      const length = getSampleValueLength(renderCellValue(column, rows[index], boolLabels));
      if (length === null) continue;
      totalLength += length;
      sampledValues += 1;
    }
    const averageLength = sampledValues > 0 ? totalLength / sampledValues : null;
    const contentWidth = averageLength === null ? headerWidth : Math.max(MIN_COLUMN_WIDTH, averageLength * 7 + 24);
    let totalWidth = 0;
    if (isNumericColumn(column)) {
      for (const total of totals) {
        const length = getSampleValueLength(renderCellValue(column, total, boolLabels));
        if (length !== null) totalWidth = Math.max(totalWidth, length * 8 + 24);
      }
    }
    fittedWidths[column.key] = Math.max(headerWidth, totalWidth, Math.min(baseWidth, contentWidth));
    baseWidths[column.key] = Math.max(headerWidth, totalWidth, baseWidth);
  }
  return { fittedWidths, baseWidths };
}

/** Presenta columnas del catalogo, estado de carga y resumenes; ordena una copia cuando se solicita. */
function DataTable({
  columns,
  data,
  loading = false,
  emptyText,
  loadingText,
  errorText,
  boolLabels,
  pageSize,
  totalItems,
  onRowDetail,
  rowDetailTooltip = getLocaleTexts().pages.dataViewer.rowDetailTooltip,
  stickyHeader = true,
  summaryRows = EMPTY_ROWS,
  fitContent = false,
  contentSized = false,
  fitColumnWidths = true,
  layoutKey = 'default',
  enableSorting = false,
  sortData = true,
  sortStringColumns = false,
  sortLabels = DEFAULT_SORT_LABELS,
  sortState: controlledSortState,
  sortStates = EMPTY_SORT_STATES,
  persistentSortKeys = EMPTY_COLUMN_KEYS,
  stickyColumnKeys = EMPTY_COLUMN_KEYS,
  onSortChange,
  onSortColumnChange,
}: DataTableProps) {
  const { pageSize: visibleRowCapacity, containerRef } = useDynamicPageSize({
    maxPageSize: pageSize,
    paddingBuffer: 24,
    observeContainerResize: true,
    resizeDebounceMs: 200,
  });
  const [columnLayouts, setColumnLayouts] = useState<Record<string, ColumnLayoutWidths & {
    rowCount: number;
    paginated: boolean;
  }>>({});
  const cachedLayout = columnLayouts[layoutKey];
  const initialLayout = useMemo(() => {
    if (loading || errorText || !columns.length || !data.length || cachedLayout) return null;
    return {
      ...(contentSized
        ? calculateColumnWidths(columns, data, boolLabels, summaryRows)
        : { fittedWidths: {}, baseWidths: {} }),
      rowCount: Math.min(pageSize, totalItems, data.length),
      paginated: totalItems > pageSize,
    };
  }, [loading, errorText, columns, data, cachedLayout, contentSized, boolLabels, pageSize, totalItems, summaryRows]);
  const layout = cachedLayout ?? initialLayout;
  const columnWidths = fitColumnWidths ? layout?.fittedWidths : layout?.baseWidths;
  const skeletonRows = layout
    ? layout.paginated ? pageSize : Math.min(layout.rowCount, visibleRowCapacity)
    : 0;

  useEffect(() => {
    if (!initialLayout) return;
    setColumnLayouts((current) => {
      if (current[layoutKey]) return current;
      const recentLayouts = Object.entries(current).slice(-7);
      return { ...Object.fromEntries(recentLayouts), [layoutKey]: initialLayout };
    });
  }, [initialLayout, layoutKey]);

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
        return compareOrderedValues(leftValue, rightValue, sortState.direction);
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
      return compareOrderedValues(leftValue, rightValue, sortState.direction);
    });
  }, [columns, data, enableSorting, sortData, sortState, sortStringColumns]);

  /** Alterna ascendente, descendente y sin orden; respeta claves persistentes y control externo. */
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

  /** Calcula posicion y fondo de una columna fijada sin modificar su ancho. */
  const getStickyColumnClass = React.useCallback((columnKey: string) => {
    const stickyIndex = stickyColumnKeys.indexOf(columnKey);
    if (stickyIndex < 0) return '';
    if (stickyIndex === 0) {
      return 'sticky left-0 z-20 w-64 min-w-64 bg-card shadow-[2px_0_0_var(--border)]';
    }
    return 'sticky left-64 z-20 w-24 min-w-24 bg-card shadow-[2px_0_0_var(--border)]';
  }, [stickyColumnKeys]);
  // Función reutilizable para manejar detalle de fila
  const handleRowDetailClick = React.useCallback(
    (e: React.MouseEvent, row: Record<string, unknown>) => {
      e.stopPropagation();
      onRowDetail?.(row);
    },
    [onRowDetail]
  );
  const boolTrueLabel = boolLabels.true;
  const boolFalseLabel = boolLabels.false;
  const tableBody = useMemo(() => {
    const boolLabels = { true: boolTrueLabel, false: boolFalseLabel };
    const stickyRows = summaryRows;
    const numericColumnKeys = new Set(columns.filter(isNumericColumn).map((column) => column.key));
    const firstNumericIndex = columns.findIndex((column) => numericColumnKeys.has(column.key));
    const summarySpan = firstNumericIndex >= 0 ? firstNumericIndex : Math.max(columns.length, 1);
    const fallbackSummaryColumn = columns.find((column) => column.key !== 'currency');
    return (
      <TableBody>
        {loading ? (
          Array.from({ length: skeletonRows }).map((_, rowIdx) => (
            <TableRow key={`skeleton-${rowIdx}`} className="h-[37px]">
              {columns.map((col) => (
                <TableCell
                  key={col.key}
                  className={numericColumnKeys.has(col.key) ? 'text-right tabular-nums' : undefined}
                >
                  <Skeleton className="h-5 w-full" />
                </TableCell>
              ))}
              {onRowDetail && <TableCell className="w-12 min-w-12" />}
            </TableRow>
          ))
        ) : (
          <>
            {[...stickyRows, ...sortedData].map((row, rowIdx) => {
              const summaryIndex = row.rowType === 'summary' && rowIdx < stickyRows.length ? rowIdx : -1;
              const isSummaryRow = row.rowType === 'summary';
              const isIncompleteRequiredRow =
                Array.isArray(row.missingRequiredParameters) &&
                row.missingRequiredParameters.length > 0;
              const summaryColumn = isSummaryRow
                ? columns.find(
                  (column) =>
                    column.key !== 'currency' &&
                    !numericColumnKeys.has(column.key) &&
                    getCellValue(row, column.key) !== '-'
                ) ?? fallbackSummaryColumn
                : undefined;
              return (
                <TableRow
                  key={row.rowType === 'summary' ? `summary-row-${rowIdx}` : `data-row-${rowIdx}`}
                  className={[
                    'h-[37px]',
                    row.rowType === 'summary'
                      ? 'sticky z-[9] bg-card font-normal shadow-[0_-4px_0_var(--card),0_2px_0_var(--border)] [&>td]:bg-card'
                      : '',
                    row.rowType === 'subtotal' ? 'font-semibold border-t-2 bg-muted/40' : '',
                    isIncompleteRequiredRow
                      ? 'bg-amber-50/40 dark:bg-amber-950/20'
                      : '',
                    onRowDetail
                      ? 'cursor-pointer hover:bg-primary/10 transition-colors'
                      : 'transition-colors',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  style={
                    summaryIndex >= 0 ? { top: `${40 + summaryIndex * 37}px` } : undefined
                  }
                  onClick={onRowDetail ? () => onRowDetail(row) : undefined}
                >
                  {columns.map((col, columnIndex) => {
                    if (isSummaryRow && columnIndex < summarySpan) {
                      if (columnIndex > 0) return null;
                      const summaryText = summaryColumn
                        ? formatCellValue(
                            getCellValue(row, summaryColumn.key),
                            boolLabels,
                            summaryColumn.type
                          )
                        : formatCellValue(getCellValue(row, 'currency'), boolLabels, 'string');
                      return (
                        <TableCell
                          key={col.key}
                          colSpan={summarySpan}
                          className={`max-w-0 font-semibold ${getStickyColumnClass(col.key)}`}
                        >
                          {typeof row._summaryDescription === 'string' ? (
                            <div className="inline-flex max-w-full min-w-0 items-center gap-1.5">
                              <div className="min-w-0">
                                <TruncatedCellContent>{summaryText}</TruncatedCellContent>
                              </div>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <button
                                    type="button"
                                    className="inline-flex shrink-0 rounded-sm text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring print:hidden"
                                    aria-label={getLocaleTexts().pages.dataViewer.calculationHelp(
                                      summaryText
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
                            </div>
                          ) : (
                            <TruncatedCellContent>{summaryText}</TruncatedCellContent>
                          )}
                        </TableCell>
                      );
                    }
                    return (
                      <TableCell
                        key={col.key}
                        className={`${contentSized ? 'max-w-0 overflow-hidden text-ellipsis' : ''} ${numericColumnKeys.has(col.key) ? 'text-right tabular-nums' : ''} ${getStickyColumnClass(col.key)} ${columnIndex === 0 && isIncompleteRequiredRow ? 'inset-shadow-[4px_0_0_var(--color-amber-500)]' : ''}`}
                      >
                        <TruncatedCellContent>{renderCellValue(col, row, boolLabels)}</TruncatedCellContent>
                      </TableCell>
                    );
                  })}
                  {onRowDetail && (
                    <TableCell className="w-12 min-w-12 p-2" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={(e) => handleRowDetailClick(e, row)}
                        className="flex size-5 items-center justify-center rounded hover:bg-primary/20 transition-colors text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        aria-label={rowDetailTooltip}
                      >
                        <Eye className="size-4" aria-hidden="true" />
                      </button>
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </>
        )}
      </TableBody>
    );
  }, [loading, skeletonRows, columns, onRowDetail, summaryRows, sortedData,
    boolTrueLabel, boolFalseLabel, getStickyColumnClass, contentSized, handleRowDetailClick,
    rowDetailTooltip]);

  const stateContent = loading && (!layout || columns.length === 0)
    ? <TableState icon={<Spinner className="size-8 text-muted-foreground" />} text={loadingText} />
    : !loading && errorText
      ? <TableState icon={<AlertCircle />} text={errorText} />
      : !loading && data.length === 0
        ? <TableState text={emptyText} icon={<Database />} />
        : null;

  return (
    <div ref={containerRef} className="h-full min-h-0 min-w-0">
      {stateContent ?? (
        <Table
          containerClassName="[scrollbar-gutter:stable]"
          style={contentSized ? { width: 1 } : undefined}
          className={
            [
              fitContent ? 'h-auto' : '',
              contentSized ? 'table-fixed min-w-full' : '',
              stickyColumnKeys.length > 0 ? 'min-w-max' : '',
            ]
              .filter(Boolean)
              .join(' ') || undefined
          }
        >
          {contentSized && (
            <colgroup>
              {columns.map((column) => (
                <col
                  key={column.key}
                  className="transition-[width] duration-200 ease-linear motion-reduce:transition-none"
                  style={{
                    width: columnWidths?.[column.key]
                      ? `${columnWidths[column.key]}px`
                      : `${getBaseColumnWidth(column)}px`,
                  }}
                />
              ))}
              {onRowDetail && <col style={{ width: ACTION_COLUMN_WIDTH, minWidth: ACTION_COLUMN_WIDTH }} />}
            </colgroup>
          )}
          <TableHeader
            className={
              stickyHeader ? '[&_th]:sticky [&_th]:top-0 [&_th]:z-10 [&_th]:bg-card' : undefined
            }
          >
            <TableRow>
              {columns.map((col) => {
                const headerLabel = toSentenceCase(col.label);
                const sortable =
                  enableSorting && (isSortableColumn(col) || (sortStringColumns && isStringColumn(col)));
                const sortDirection =
                  sortStates.find((state) => state.key === col.key)?.direction ??
                  (sortState?.key === col.key ? sortState.direction : null);
                const numeric = isNumericColumn(col);
                const date = isDateColumn(col);
                const logicalRule = col.logicalExpression || col.description ? (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        className="inline-flex shrink-0 rounded-sm text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        aria-label={col.description
                          ? getLocaleTexts().pages.dataViewer.calculationHelp(headerLabel)
                          : getLocaleTexts().pages.dataViewer.logicalRule}
                      >
                        <Info className="size-3.5" aria-hidden="true" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="max-w-sm whitespace-normal">
                      <p>{col.description ?? col.logicalExpression}</p>
                    </TooltipContent>
                  </Tooltip>
                ) : null;
                const sortIcon = sortDirection
                  ? date
                    ? sortDirection === 'asc'
                      ? <CalendarArrowUp className="size-4" aria-hidden="true" />
                      : <CalendarArrowDown className="size-4" aria-hidden="true" />
                    : numeric
                      ? sortDirection === 'asc'
                        ? <ArrowUp10 className="size-4" aria-hidden="true" />
                        : <ArrowDown10 className="size-4" aria-hidden="true" />
                      : sortDirection === 'asc'
                        ? <ArrowDownAZ className="size-4" aria-hidden="true" />
                        : <ArrowUpAZ className="size-4" aria-hidden="true" />
                  : date
                    ? <CalendarDays className="size-4" aria-hidden="true" />
                    : <ArrowUpDown className="size-4" aria-hidden="true" />;
                const headerContent = (
                  <span
                    className={`inline-flex min-w-0 items-center gap-1.5 ${contentSized ? 'max-w-full' : ''}`}
                  >
                    <span className="min-w-0">
                      <TruncatedCellContent focusable={!sortable}>
                      {headerLabel}
                      </TruncatedCellContent>
                    </span>
                    {sortable && <span className="shrink-0">{sortIcon}</span>}
                  </span>
                );
                const header = sortable ? (
                  <button
                    type="button"
                    className="inline-flex max-w-full min-h-8 items-center gap-2 rounded-sm font-medium hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    onClick={() => handleSort(col)}
                    disabled={loading}
                    aria-label={
                      sortDirection === 'asc'
                        ? `${headerLabel}: ${sortLabels.descending}`
                        : sortDirection === 'desc'
                          ? `${headerLabel}: ${
                              persistentSortKeys.includes(col.key)
                                ? sortLabels.ascending
                                : sortLabels.unsorted
                            }`
                          : `${headerLabel}: ${sortLabels.ascending}`
                    }
                  >
                    {headerContent}
                  </button>
                ) : (
                  headerContent
                );

                return (
                  <TableHead
                    key={col.key}
                    aria-sort={
                      sortDirection === 'asc'
                        ? 'ascending'
                        : sortDirection === 'desc'
                          ? 'descending'
                          : undefined
                    }
                    className={`${contentSized ? 'max-w-0 overflow-hidden' : ''} ${getStickyColumnClass(col.key)} ${
                      sortDirection ? 'bg-primary/10 text-primary' : ''
                    }`}
                  >
                    <span className="inline-flex max-w-full items-center gap-1.5">
                      {header}
                      {logicalRule}
                    </span>
                  </TableHead>
                );
              })}
              {onRowDetail && <TableHead className="w-12 min-w-12 text-center"><span className="sr-only">{getLocaleTexts().pages.dataViewer.actions}</span></TableHead>}
            </TableRow>
          </TableHeader>
          {tableBody}
        </Table>
      )}
    </div>
  );
}

export default React.memo(DataTable);
