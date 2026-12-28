'use client';

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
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
import { HoverTooltip, OverflowTooltipSpan } from '@/components/ui/overflow-tooltip';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ParameterFieldControl } from '@/components/appModals/rowDetailModalComponents/ParamValueEditor';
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
import { normalizeTypedParameterValue } from '@/utils/parameterValue';
import { isNumericParameterType } from '@ikxvxn/databi-sharedtypes';
import { getLocaleTexts } from '@/i18n';
import { toSentenceCase } from '@/lib/utils';
import { useDynamicPageSize } from '@/hooks/useDynamicPageSize';

type TableSortState = { key: string; direction: 'asc' | 'desc' };

const MIN_COLUMN_WIDTH = 80;
const SELECTION_COLUMN_WIDTH = 40;
const ACTION_COLUMN_WIDTH = 96;
const MAX_NAME_COLUMN_WIDTH = 520;
const MAX_TEXT_COLUMN_WIDTH = 440;
const MAX_NUMERIC_COLUMN_WIDTH = 200;
const EMPTY_ROWS: Record<string, unknown>[] = [];
const EMPTY_COLUMN_KEYS: string[] = [];
const EMPTY_SORT_STATES: TableSortState[] = [];
const EMPTY_SELECTED_KEYS = new Set<string>();
const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const DEFAULT_SORT_LABELS = {
  ascending: getLocaleTexts().common.ariaLabels.sortAscending,
  descending: getLocaleTexts().common.ariaLabels.sortDescending,
  unsorted: getLocaleTexts().common.ariaLabels.sortUnsorted,
};

export interface ColumnLayoutWidths {
  fittedWidths: Record<string, number>;
  baseWidths: Record<string, number>;
  hasActions: boolean;
}

export type DataTableLayouts = Record<string, ColumnLayoutWidths & {
  rowCount: number;
  paginated: boolean;
}>;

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
  onRowClick?: (row: Record<string, unknown>) => void;
  renderRowActions?: (row: Record<string, unknown>) => React.ReactNode;
  isRowDetailAvailable?: (row: Record<string, unknown>) => boolean;
  rowDetailTooltip?: string;
  stickyHeader?: boolean;
  summaryRows?: Record<string, unknown>[];
  fitContent?: boolean;
  contentSized?: boolean;
  fitColumnWidths?: boolean;
  layoutKey?: string;
  stickyActionColumn?: boolean;
  columnLayoutCache?: DataTableLayouts;
  onColumnLayoutCacheChange?: Dispatch<SetStateAction<DataTableLayouts>>;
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
  rowKeyField?: string;
  selectedRowKeys?: Set<string>;
  onRowSelectionChange?: (rowKey: string, selected: boolean) => void;
  onSelectAllRows?: (selected: boolean) => void;
  selectAllAriaLabel?: string;
  editableParameter?: {
    id: string;
    name: string;
    parameterType: string;
    categories?: string[];
    discreteCount?: number;
    externalDbId?: string;
    tableName?: string;
  };
  editableRowValues?: Record<string, unknown>;
  onEditableValueCommit?: (rowKey: string, value: unknown) => Promise<void> | void;
  editingRowKey?: string | null;
}

const EditableParameterCell = React.memo(function EditableParameterCell({
  value,
  parameter,
  boolLabels,
  saving,
  onCommit,
}: {
  value: unknown;
  parameter: NonNullable<DataTableProps['editableParameter']>;
  boolLabels: { true: string; false: string };
  saving: boolean;
  onCommit: (value: unknown) => Promise<void> | void;
}) {
  const [draft, setDraft] = useState<unknown>(value);
  const focusedRef = useRef(false);
  const lastSentRef = useRef<{ active: boolean; value: unknown }>({ active: false, value: undefined });
  useEffect(() => {
    if (!focusedRef.current) {
      setDraft(value);
      lastSentRef.current = { active: false, value: undefined };
    }
  }, [value]);

  const type = parameter.parameterType.toLowerCase();
  const isImmediateCommit =
    type === 'boolean' ||
    type === 'bool' ||
    type === 'date' ||
    type === 'geolocation' ||
    type === 'category' ||
    type === 'numeric_discrete';

  const emitChange = (next: unknown) => {
    if (lastSentRef.current.active && Object.is(lastSentRef.current.value, next)) {
      return;
    }
    lastSentRef.current = { active: true, value: next };
    void onCommit(next);
  };

  const commit = (raw: unknown = draft) => {
    emitChange(normalizeTypedParameterValue(raw, parameter.parameterType));
  };

  return (
    <div
      className="flex h-7 w-full min-w-0 max-w-full items-center gap-1 overflow-hidden"
      onClick={(event) => event.stopPropagation()}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onBlur={(event) => {
        const related = event.relatedTarget as Node | null;
        if (!related || !event.currentTarget.contains(related)) {
          focusedRef.current = false;
          if (!isImmediateCommit && lastSentRef.current.active) {
            commit(draft);
          }
        }
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !isImmediateCommit) {
          event.preventDefault();
          commit(draft);
        }
        if (event.key === 'Escape') {
          setDraft(value);
          lastSentRef.current = { active: false, value: undefined };
        }
      }}
    >
      <div className="min-w-0 flex-1">
        <ParameterFieldControl
          parameter={parameter}
          ariaLabel={parameter.name}
          value={draft}
          onChange={(nextVal) => {
            setDraft(nextVal);
            if (isImmediateCommit) {
              commit(nextVal);
            } else {
              // Sincroniza borradores de texto/número continuo al vuelo para habilitar
              // Guardar sin exigir salir de la celda; se normaliza al guardar/salir.
              emitChange(nextVal);
            }
          }}
          externalDbId={parameter.externalDbId}
          tableName={parameter.tableName}
          boolLabels={boolLabels}
          clearBooleanValue={null}
          disabled={saving}
          compact
        />
      </div>
      {saving ? <Spinner className="size-3.5 shrink-0 text-muted-foreground" /> : null}
    </div>
  );
});

interface DataTableRowProps {
  row: Record<string, unknown>;
  rowIdx: number;
  columns: TableColumn[];
  boolLabels: { true: string; false: string };
  contentSized: boolean;
  selectionEnabled: boolean;
  rowKeyField?: string;
  rowSelectionKey: string | null;
  isRowSelected: boolean;
  toggleRowOnClick: boolean;
  hasRowActions: boolean;
  canDetail: boolean;
  stickyActionColumn: boolean;
  rowDetailTooltip: string;
  isSummaryRow: boolean;
  summaryIndex: number;
  summarySpan: number;
  summaryColumn?: TableColumn;
  isIncompleteRequiredRow: boolean;
  editableParameter?: DataTableProps['editableParameter'];
  canEditParameter: boolean;
  isRowSaving: boolean;
  overrideValue: unknown;
  hasOverrideValue: boolean;
  numericColumnKeys: Set<string>;
  getStickyColumnClass: (key: string) => string;
  onRowClick?: (row: Record<string, unknown>) => void;
  onRowDetailClick: (e: React.MouseEvent, row: Record<string, unknown>) => void;
  onRowSelectionChange?: (rowKey: string, selected: boolean) => void;
  renderRowActions?: (row: Record<string, unknown>) => React.ReactNode;
  onEditableValueCommit?: (rowKey: string, value: unknown) => Promise<void> | void;
}

const DataTableRow = React.memo(function DataTableRow({
  row,
  columns,
  boolLabels,
  contentSized,
  selectionEnabled,
  rowKeyField,
  rowSelectionKey,
  isRowSelected,
  toggleRowOnClick,
  hasRowActions,
  canDetail,
  stickyActionColumn,
  rowDetailTooltip,
  isSummaryRow,
  summaryIndex,
  summarySpan,
  summaryColumn,
  isIncompleteRequiredRow,
  editableParameter,
  canEditParameter,
  isRowSaving,
  overrideValue,
  hasOverrideValue,
  numericColumnKeys,
  getStickyColumnClass,
  onRowClick,
  onRowDetailClick,
  onRowSelectionChange,
  renderRowActions,
  onEditableValueCommit,
}: DataTableRowProps) {
  const rowKeyValue = rowKeyField ? String(row[rowKeyField]) : '';
  return (
    <TableRow
      className={[
        'h-[37px]',
        isSummaryRow
          ? 'sticky z-[9] bg-card font-normal shadow-[0_-4px_0_var(--card),0_2px_0_var(--border)] [&>td]:bg-card'
          : '',
        row.rowType === 'subtotal' ? 'font-semibold border-t-2 bg-muted/40' : '',
        isIncompleteRequiredRow
          ? 'bg-amber-50/40 dark:bg-amber-950/20'
          : '',
        isRowSelected ? 'bg-primary/5' : '',
        canDetail || onRowClick || toggleRowOnClick
          ? 'cursor-pointer hover:bg-primary/10 transition-colors'
          : 'transition-colors',
      ]
        .filter(Boolean)
        .join(' ')}
      style={
        summaryIndex >= 0 ? { top: `${40 + summaryIndex * 37}px` } : undefined
      }
      onClick={
        canDetail
          ? (e) => onRowDetailClick(e, row)
          : onRowClick && !isSummaryRow
            ? () => onRowClick(row)
            : toggleRowOnClick && rowSelectionKey
              ? () => onRowSelectionChange?.(rowSelectionKey, !isRowSelected)
              : undefined
      }
    >
      {selectionEnabled && (
        <TableCell
          className="w-10 min-w-10 p-1 text-center"
          onClick={(event) => event.stopPropagation()}
        >
          {!isSummaryRow && rowKeyField ? (
            <Checkbox
              checked={isRowSelected}
              onChange={(event) =>
                onRowSelectionChange?.(rowKeyValue, event.target.checked)
              }
              aria-label={getLocaleTexts().pages.dataViewer.population.selectRow(rowKeyValue)}
            />
          ) : null}
        </TableCell>
      )}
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
                  <HoverTooltip
                    side="top"
                    sideOffset={6}
                    contentClassName="w-max max-w-[calc(100vw-2rem)] whitespace-normal text-wrap"
                    content={<p>{row._summaryDescription}</p>}
                  >
                    <button
                      type="button"
                      className="inline-flex shrink-0 rounded-sm text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring print:hidden"
                      aria-label={getLocaleTexts().pages.dataViewer.calculationHelp(summaryText)}
                    >
                      <Info className="size-3.5" aria-hidden="true" />
                    </button>
                  </HoverTooltip>
                </div>
              ) : (
                <TruncatedCellContent>{summaryText}</TruncatedCellContent>
              )}
            </TableCell>
          );
        }
        const isEditableColumn = Boolean(
          canEditParameter && editableParameter && col.key === editableParameter.name
        );
        const isPinnedRightEditable = isEditableColumn && !hasRowActions;
        const cellEditableValue = hasOverrideValue ? overrideValue : getCellValue(row, col.key);
        return (
          <TableCell
            key={col.key}
            className={[
              contentSized && !isEditableColumn ? 'max-w-0 overflow-hidden text-ellipsis' : '',
              numericColumnKeys.has(col.key) && !isEditableColumn ? 'text-right tabular-nums' : '',
              getStickyColumnClass(col.key),
              isEditableColumn
                ? contentSized
                  ? 'h-[37px] max-h-[37px] max-w-0 overflow-hidden px-1.5 py-0.5 align-middle'
                  : 'h-[37px] max-h-[37px] w-[200px] max-w-[220px] overflow-hidden px-1.5 py-0.5 align-middle'
                : col.compactCell
                  ? 'h-[37px] py-0.5 align-middle'
                  : '',
              isPinnedRightEditable ? 'sticky right-0 z-20 bg-card shadow-[inset_1px_0_0_var(--border)]' : '',
              columnIndex === 0 && isIncompleteRequiredRow ? 'inset-shadow-[4px_0_0_var(--color-amber-500)]' : '',
            ].filter(Boolean).join(' ')}
          >
            {isEditableColumn &&
            editableParameter &&
            onEditableValueCommit &&
            rowKeyField &&
            !isSummaryRow ? (
              <EditableParameterCell
                value={cellEditableValue}
                parameter={editableParameter}
                boolLabels={boolLabels}
                saving={isRowSaving}
                onCommit={(value) => onEditableValueCommit(rowKeyValue, value)}
              />
            ) : (
              <TruncatedCellContent>{renderCellValue(col, row, boolLabels)}</TruncatedCellContent>
            )}
          </TableCell>
        );
      })}
      {hasRowActions && (
        <TableCell
          className={stickyActionColumn
            ? 'sticky right-0 z-10 min-w-24 border-l-0 bg-card p-1 shadow-[inset_1px_0_0_var(--border)]'
            : 'min-w-24 border-l border-border p-1'}
          onClick={(e) => e.stopPropagation()}
        >
          {renderRowActions ? (
            <div className="flex items-center justify-center gap-1">
              {renderRowActions(row)}
            </div>
          ) : canDetail ? (
            <div className="flex justify-center">
              <HoverTooltip side="top" content={rowDetailTooltip}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="!size-7 !p-0 text-primary hover:bg-primary/10 hover:text-primary"
                  onClick={(e) => onRowDetailClick(e, row)}
                  aria-label={rowDetailTooltip}
                >
                  <Eye className="size-4" aria-hidden="true" />
                </Button>
              </HoverTooltip>
            </div>
          ) : null}
        </TableCell>
      )}
    </TableRow>
  );
});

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

function getRenderedTextLength(value: unknown): number | null {
  if (typeof value === 'string') return value.trim().length || null;
  if (typeof value === 'number' || typeof value === 'bigint') return String(value).length;
  if (Array.isArray(value)) {
    const childLengths = value.map(getRenderedTextLength).filter((length): length is number => length !== null);
    return childLengths.length > 0 ? childLengths.reduce((total, length) => total + length, 2 * (childLengths.length - 1)) : null;
  }
  if (!React.isValidElement(value)) return null;
  const props = value.props as Record<string, unknown>;
  if (Array.isArray(props.items)) {
    const itemsLength = getRenderedTextLength(props.items);
    return itemsLength !== null ? itemsLength + props.items.length * 3 : null;
  }
  const innerLength = getRenderedTextLength(props.label ?? props.name ?? props.value ?? props.children);
  if (innerLength === null) return null;
  // Reserve horizontal padding for pill/badge-like elements.
  const isBadgeLike =
    'variant' in props ||
    (typeof props.className === 'string' && /\brounded-full\b|\bpx-/.test(props.className));
  return isBadgeLike ? innerLength + 4 : innerLength;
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
    if (React.isValidElement(value)) return getRenderedTextLength(value);
    const record = value as Record<string, unknown>;
    if (typeof record.name === 'string') return record.name.length;
    if (Object.keys(record).length === 1) return getSampleValueLength(record.value);
    return 36;
  }
  return null;
}

function getColumnWidthKind(column: TableColumn): 'date' | 'time' | 'dateTime' | 'name' | 'other' {
  const identifier = `${column.key} ${column.label}`
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase();
  const type = getColumnType(column);
  if (/date.?time|timestamp|fecha.?hora/.test(`${type} ${identifier}`)) return 'dateTime';
  if (type.includes('time') || /\b(time|hora)\b/.test(identifier)) return 'time';
  if (isDateColumn(column) || /\b(date|fecha)\b/.test(identifier)) return 'date';
  if (/\b(name|nombre|user|usuario|actor|customer|cliente|resource|recurso|entity|entidad)\b/.test(identifier)) return 'name';
  return 'other';
}

function getBaseColumnWidth(column: TableColumn): number {
  const type = getColumnType(column);
  const widthKind = getColumnWidthKind(column);
  if (widthKind === 'dateTime') return 152;
  if (widthKind === 'date') return 112;
  if (widthKind === 'time') return 96;
  if (isNumericColumn(column)) return 144;
  if (['boolean', 'bool'].includes(type)) return 112;
  if (['json', 'object', 'array', 'binary', 'blob', 'geometry', 'geography', 'geolocation']
    .some((otherType) => type.includes(otherType))) return 96;
  return 256;
}

function getMaxFittedColumnWidth(column: TableColumn): number {
  const widthKind = getColumnWidthKind(column);
  if (widthKind === 'date') return 128;
  if (widthKind === 'time') return 112;
  if (widthKind === 'dateTime') return 168;
  if (isNumericColumn(column)) return MAX_NUMERIC_COLUMN_WIDTH;
  const type = getColumnType(column);
  if (['boolean', 'bool'].includes(type)) return 136;
  if (['json', 'object', 'array', 'binary', 'blob', 'geometry', 'geography', 'geolocation']
    .some((otherType) => type.includes(otherType))) return 240;
  return widthKind === 'name' ? MAX_NAME_COLUMN_WIDTH : MAX_TEXT_COLUMN_WIDTH;
}

function getColumnGrowthPriority(column: TableColumn): number {
  const widthKind = getColumnWidthKind(column);
  if (widthKind === 'name') return 4;
  if (widthKind === 'date') return 0.5;
  if (widthKind === 'time') return 0.4;
  if (widthKind === 'dateTime') return 0.6;
  if (isNumericColumn(column)) return 1.25;

  const type = getColumnType(column);
  if (['boolean', 'bool'].includes(type)) return 0.7;
  if (['json', 'object', 'array', 'binary', 'blob', 'geometry', 'geography', 'geolocation']
    .some((otherType) => type.includes(otherType))) return 0.8;
  return 3;
}

function allocateProportionalSpace(
  widths: Record<string, number>,
  targetColumns: TableColumn[],
  remaining: number,
  getMaxWidth?: (column: TableColumn) => number
): number {
  let pool = remaining;
  while (pool > 0) {
    const growableColumns = targetColumns.filter((column) => {
      const current = widths[column.key] ?? getBaseColumnWidth(column);
      const max = getMaxWidth ? getMaxWidth(column) : Number.POSITIVE_INFINITY;
      return current < max;
    });
    if (growableColumns.length === 0) break;

    const priorities = growableColumns.map(getColumnGrowthPriority);
    const totalPriority = priorities.reduce((total, priority) => total + priority, 0);
    const roundSpace = pool;
    let allocated = 0;

    growableColumns.forEach((column, index) => {
      const currentWidth = widths[column.key] ?? getBaseColumnWidth(column);
      const max = getMaxWidth ? getMaxWidth(column) : Number.POSITIVE_INFINITY;
      const capacity = max - currentWidth;
      const share = Math.min(capacity, Math.floor((roundSpace * priorities[index]) / totalPriority));
      if (share > 0) {
        widths[column.key] = currentWidth + share;
        allocated += share;
      }
    });
    pool -= allocated;

    if (pool > 0) {
      const nextColumn = growableColumns.reduce<TableColumn | undefined>((best, column) => {
        const current = widths[column.key] ?? getBaseColumnWidth(column);
        const max = getMaxWidth ? getMaxWidth(column) : Number.POSITIVE_INFINITY;
        if (current >= max) return best;
        return !best || getColumnGrowthPriority(column) > getColumnGrowthPriority(best) ? column : best;
      }, undefined);
      if (!nextColumn) break;
      const currentWidth = widths[nextColumn.key] ?? getBaseColumnWidth(nextColumn);
      const max = getMaxWidth ? getMaxWidth(nextColumn) : Number.POSITIVE_INFINITY;
      const increment = Math.min(1, pool, max - currentWidth);
      widths[nextColumn.key] = currentWidth + increment;
      pool -= increment;
    }
  }

  return pool;
}

function distributeAvailableColumnWidth(
  columns: TableColumn[],
  initialWidths: Record<string, number>,
  availableWidth: number,
  editableColumnKey?: string
): Record<string, number> {
  const widths = { ...initialWidths };
  if (editableColumnKey) {
    const editableColumn = columns.find((column) => column.key === editableColumnKey);
    if (editableColumn) {
      widths[editableColumnKey] = Math.max(
        200,
        widths[editableColumnKey] ?? getBaseColumnWidth(editableColumn)
      );
    }
  }
  let remaining = Math.max(
    0,
    availableWidth -
      columns.reduce(
        (total, column) => total + (widths[column.key] ?? getBaseColumnWidth(column)),
        0
      )
  );
  if (remaining <= 0 || columns.length === 0) return widths;

  // Pass 1: grow columns within soft semantic caps.
  remaining = allocateProportionalSpace(widths, columns, remaining, getMaxFittedColumnWidth);
  if (remaining <= 0) return widths;

  // Pass 2: distribute remaining surplus across data columns (preferring flexible text/name
  // columns and excluding any pinned editable column) so compact trailing/action columns stay bounded.
  const nonEditable = editableColumnKey
    ? columns.filter((column) => column.key !== editableColumnKey)
    : columns;
  const candidatePool = nonEditable.length > 0 ? nonEditable : columns;
  const flexiblePool = candidatePool.filter((column) => {
    const widthKind = getColumnWidthKind(column);
    const type = getColumnType(column);
    return (
      !isNumericColumn(column) &&
      widthKind !== 'date' &&
      widthKind !== 'time' &&
      widthKind !== 'dateTime' &&
      !['boolean', 'bool'].includes(type)
    );
  });

  allocateProportionalSpace(
    widths,
    flexiblePool.length > 0 ? flexiblePool : candidatePool,
    remaining
  );
  return widths;
}

function mergeColumnLayouts(
  previous: ColumnLayoutWidths & { rowCount: number; paginated: boolean } | undefined,
  measured: ColumnLayoutWidths & { rowCount: number; paginated: boolean }
): ColumnLayoutWidths & { rowCount: number; paginated: boolean } {
  if (!previous) return measured;
  const keys = new Set([...Object.keys(previous.fittedWidths), ...Object.keys(measured.fittedWidths)]);
  const fittedWidths: Record<string, number> = {};
  const baseWidths: Record<string, number> = {};
  for (const key of keys) {
    fittedWidths[key] = previous.fittedWidths[key] ?? measured.fittedWidths[key] ?? 0;
    baseWidths[key] = previous.baseWidths[key] ?? measured.baseWidths[key] ?? 0;
  }
  return {
    fittedWidths,
    baseWidths,
    hasActions: measured.hasActions,
    rowCount: measured.rowCount,
    paginated: measured.paginated,
  };
}

function areColumnLayoutsEqual(
  left: (ColumnLayoutWidths & { rowCount: number; paginated: boolean }) | undefined,
  right: ColumnLayoutWidths & { rowCount: number; paginated: boolean }
): boolean {
  if (
    !left ||
    left.hasActions !== right.hasActions ||
    !Object.is(left.rowCount, right.rowCount) ||
    left.paginated !== right.paginated
  ) {
    return false;
  }
  const keys = new Set([...Object.keys(left.fittedWidths), ...Object.keys(right.fittedWidths)]);
  for (const key of keys) {
    if (
      !Object.is(left.fittedWidths[key], right.fittedWidths[key]) ||
      !Object.is(left.baseWidths[key], right.baseWidths[key])
    ) {
      return false;
    }
  }
  return true;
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
}: {
  children: React.ReactNode;
}) {
  return (
    <OverflowTooltipSpan className="block min-w-0 truncate leading-5 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      {children}
    </OverflowTooltipSpan>
  );
});

function calculateColumnWidths(
  columns: TableColumn[],
  rows: Record<string, unknown>[],
  boolLabels: { true: string; false: string },
  generalTotals: Record<string, unknown>[],
  hasActions: boolean,
  previousLayout?: ColumnLayoutWidths
): ColumnLayoutWidths {
  const fittedWidths: Record<string, number> = {};
  const baseWidths: Record<string, number> = {};
  const totals = [...generalTotals, ...rows.filter((row) => row.rowType === 'summary')];
  for (const column of columns) {
    if (previousLayout?.fittedWidths[column.key] !== undefined && previousLayout.baseWidths[column.key] !== undefined) {
      fittedWidths[column.key] = previousLayout.fittedWidths[column.key];
      baseWidths[column.key] = previousLayout.baseWidths[column.key];
      continue;
    }
    const widthKind = getColumnWidthKind(column);
    const baseWidth = getBaseColumnWidth(column);
    const maxFittedWidth = Math.max(column.minWidth ?? 0, column.maxWidth ?? getMaxFittedColumnWidth(column));
    const headerWidth = Math.min(maxFittedWidth, Math.max(
      MIN_COLUMN_WIDTH,
      (column.label.length + 3) * 7.2 + 48 + (column.logicalExpression || column.description ? 20 : 0) +
        (column.headerAdornment ? 24 : 0)
    ));
    let longestValueLength: number | null = null;
    for (let index = 0; index < Math.min(rows.length, 32); index += 1) {
      const rawValue = getCellValue(rows[index], column.key);
      if (rawValue === null || rawValue === undefined || (typeof rawValue === 'string' && !rawValue.trim())) continue;
      // Avoid invoking arbitrary JSX render() during width sampling for plain primitive values
      // unless the column is a boolean/object/array whose render may map to pills or formatted labels.
      const isPlainPrimitive =
        typeof rawValue === 'string' ||
        typeof rawValue === 'number' ||
        typeof rawValue === 'bigint' ||
        rawValue instanceof Date;
      const sample = isPlainPrimitive && !column.render
        ? formatCellValue(rawValue, boolLabels, column.type)
        : isPlainPrimitive
          ? formatCellValue(rawValue, boolLabels, column.type)
          : renderCellValue(column, rows[index], boolLabels);
      const length = getSampleValueLength(sample);
      if (length === null) continue;
      longestValueLength = Math.max(longestValueLength ?? 0, length);
    }
    let contentWidth = longestValueLength === null
      ? headerWidth
      : Math.max(MIN_COLUMN_WIDTH, longestValueLength * 7.2 + 24);
    if (widthKind === 'name') contentWidth = Math.max(176, contentWidth);
    contentWidth = Math.min(maxFittedWidth, contentWidth);
    let totalWidth = 0;
    if (isNumericColumn(column)) {
      for (const total of totals) {
        const totalRaw = getCellValue(total, column.key);
        const totalSample =
          typeof totalRaw === 'string' || typeof totalRaw === 'number' || typeof totalRaw === 'bigint'
            ? formatCellValue(totalRaw, boolLabels, column.type)
            : renderCellValue(column, total, boolLabels);
        const length = getSampleValueLength(totalSample);
        if (length !== null) totalWidth = Math.max(totalWidth, length * 8 + 24);
      }
    }
    const minColumnWidth = column.minWidth ?? 0;
    const cappedBaseWidth = column.maxWidth ? Math.min(column.maxWidth, baseWidth) : baseWidth;
    fittedWidths[column.key] = Math.max(minColumnWidth, headerWidth, totalWidth, contentWidth);
    baseWidths[column.key] = Math.max(minColumnWidth, headerWidth, totalWidth, cappedBaseWidth);
  }
  return { fittedWidths, baseWidths, hasActions };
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
  onRowClick,
  renderRowActions,
  isRowDetailAvailable,
  rowDetailTooltip = getLocaleTexts().pages.dataViewer.rowDetailTooltip,
  stickyHeader = true,
  summaryRows = EMPTY_ROWS,
  fitContent = false,
  contentSized = false,
  fitColumnWidths = true,
  layoutKey = 'default',
  stickyActionColumn = true,
  columnLayoutCache,
  onColumnLayoutCacheChange,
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
  rowKeyField,
  selectedRowKeys = EMPTY_SELECTED_KEYS,
  onRowSelectionChange,
  onSelectAllRows,
  selectAllAriaLabel,
  editableParameter,
  editableRowValues,
  onEditableValueCommit,
  editingRowKey = null,
}: DataTableProps) {
  const { pageSize: visibleRowCapacity, containerRef } = useDynamicPageSize({
    maxPageSize: pageSize,
    paddingBuffer: 24,
    observeContainerResize: true,
    resizeDebounceMs: 200,
  });
  const [tableContainer, setTableContainer] = useState<HTMLDivElement | null>(null);
  const [availableTableWidth, setAvailableTableWidth] = useState(0);
  const setContainerRefs = React.useCallback((node: HTMLDivElement | null) => {
    containerRef(node);
    setTableContainer(node);
  }, [containerRef]);
  const [internalColumnLayouts, setInternalColumnLayouts] = useState<DataTableLayouts>({});
  const columnLayouts = columnLayoutCache ?? internalColumnLayouts;
  const setColumnLayouts = onColumnLayoutCacheChange ?? setInternalColumnLayouts;
  const cachedLayout = columnLayouts[layoutKey];
  const cachedLayoutRef = useRef(cachedLayout);
  cachedLayoutRef.current = cachedLayout;
  const hasRowActions = Boolean(
    renderRowActions
      ? data.length > 0 || summaryRows.length > 0 || (loading && cachedLayout?.hasActions)
      : onRowDetail && (
          data.some((row) => !isRowDetailAvailable || isRowDetailAvailable(row)) ||
          summaryRows.some((row) => !isRowDetailAvailable || isRowDetailAvailable(row)) ||
          (loading && cachedLayout?.hasActions)
        )
  );
  const selectionEnabled = Boolean(rowKeyField && onRowSelectionChange);
  const measuredLayout = useMemo(() => {
    if (loading || errorText || !columns.length || !data.length) return null;
    return {
      ...(contentSized
        ? calculateColumnWidths(columns, data, boolLabels, summaryRows, hasRowActions, cachedLayoutRef.current)
        : { fittedWidths: {}, baseWidths: {}, hasActions: hasRowActions }),
      rowCount: Math.min(pageSize, totalItems, data.length),
      paginated: totalItems > pageSize,
    };
  }, [loading, errorText, columns, data, contentSized, boolLabels, pageSize, totalItems, summaryRows, hasRowActions, layoutKey]);
  const layout = useMemo(() => {
    if (!measuredLayout) return cachedLayout ?? null;
    return mergeColumnLayouts(cachedLayout, measuredLayout);
  }, [cachedLayout, measuredLayout]);
  const initialColumnWidths = fitColumnWidths ? layout?.fittedWidths : layout?.baseWidths;
  const editableColumnKey =
    editableParameter && onEditableValueCommit ? editableParameter.name : undefined;
  const columnWidths = useMemo(
    () => {
      if (!initialColumnWidths) return undefined;
      const availableColumnWidth = Math.max(
        0,
        availableTableWidth -
          (hasRowActions ? ACTION_COLUMN_WIDTH : 0) -
          (selectionEnabled ? SELECTION_COLUMN_WIDTH : 0)
      );
      return distributeAvailableColumnWidth(
        columns,
        initialColumnWidths,
        availableColumnWidth,
        editableColumnKey
      );
    },
    [availableTableWidth, columns, editableColumnKey, hasRowActions, initialColumnWidths, selectionEnabled]
  );
  const effectiveRowCapacity = visibleRowCapacity > 0 ? visibleRowCapacity : pageSize;
  const skeletonRows = layout
    ? layout.paginated ? pageSize : Math.max(1, Math.min(layout.rowCount, effectiveRowCapacity))
    : 0;
  const stateContent = loading && (!layout || columns.length === 0)
    ? <TableState icon={<Spinner className="size-8 text-muted-foreground" />} text={loadingText} />
    : !loading && errorText
      ? <TableState icon={<AlertCircle />} text={errorText} />
      : !loading && data.length === 0
        ? <TableState text={emptyText} icon={<Database />} />
        : null;
  const hasTable = !stateContent;

  useEffect(() => {
    if (!measuredLayout) return;
    setColumnLayouts((current) => {
      const mergedLayout = mergeColumnLayouts(current[layoutKey], measuredLayout);
      if (areColumnLayoutsEqual(current[layoutKey], mergedLayout)) return current;
      return { ...current, [layoutKey]: mergedLayout };
    });
  }, [measuredLayout, layoutKey, setColumnLayouts]);

  useIsomorphicLayoutEffect(() => {
    if (!tableContainer || !contentSized || !hasTable) {
      setAvailableTableWidth(0);
      return;
    }
    const tableRegion = tableContainer.querySelector<HTMLElement>('[data-slot="table-container"]');
    let rafId = 0;
    const measureWidth = () => {
      const nextWidth = tableRegion?.clientWidth ?? tableContainer.clientWidth;
      setAvailableTableWidth((current) => current === nextWidth ? current : nextWidth);
    };
    measureWidth();
    const observer = new ResizeObserver(() => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(measureWidth);
    });
    observer.observe(tableContainer);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [contentSized, tableContainer, hasTable]);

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
  const selectableRows = useMemo(
    () => (selectionEnabled ? sortedData.filter((row) => row.rowType !== 'summary') : EMPTY_ROWS),
    [selectionEnabled, sortedData]
  );
  const selectedPageCount = useMemo(
    () =>
      selectionEnabled && rowKeyField
        ? selectableRows.filter((row) => selectedRowKeys.has(String(row[rowKeyField]))).length
        : 0,
    [rowKeyField, selectableRows, selectedRowKeys, selectionEnabled]
  );
  const allPageRowsSelected = selectableRows.length > 0 && selectedPageCount === selectableRows.length;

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
  const canShowRowDetail = React.useCallback(
    (row: Record<string, unknown>) => Boolean(onRowDetail && (!isRowDetailAvailable || isRowDetailAvailable(row))),
    [isRowDetailAvailable, onRowDetail]
  );
  const boolTrueLabel = boolLabels.true;
  const boolFalseLabel = boolLabels.false;
  const stableBoolLabels = useMemo(
    () => ({ true: boolTrueLabel, false: boolFalseLabel }),
    [boolTrueLabel, boolFalseLabel]
  );
  const numericColumnKeys = useMemo(
    () => new Set(columns.filter(isNumericColumn).map((column) => column.key)),
    [columns]
  );
  const canEditParameter = Boolean(editableParameter && onEditableValueCommit);
  const tableBody = useMemo(() => {
    const stickyRows = summaryRows;
    const firstNumericIndex = columns.findIndex((column) => numericColumnKeys.has(column.key));
    const summarySpan = firstNumericIndex >= 0 ? firstNumericIndex : Math.max(columns.length, 1);
    const fallbackSummaryColumn = columns.find((column) => column.key !== 'currency');
    const showSkeletonRows = loading && sortedData.length === 0 && stickyRows.length === 0;
    const isRevalidating = loading && !showSkeletonRows;
    return (
      <TableBody
        className={
          showSkeletonRows
            ? undefined
            : isRevalidating
              ? 'opacity-60 pointer-events-none transition-opacity duration-150'
              : 'databi-reveal'
        }
        aria-busy={loading || undefined}
      >
        {showSkeletonRows ? (
          Array.from({ length: skeletonRows }).map((_, rowIdx) => (
            <TableRow key={`skeleton-${rowIdx}`} className="h-[37px]">
              {selectionEnabled && <TableCell className="w-10 min-w-10" />}
              {columns.map((col) => (
                <TableCell
                  key={col.key}
                  className={numericColumnKeys.has(col.key) ? 'text-right tabular-nums' : undefined}
                >
                  <Skeleton className="h-5 w-full" />
                </TableCell>
              ))}
              {hasRowActions && (
                <TableCell className={stickyActionColumn
                  ? 'sticky right-0 z-10 min-w-24 border-l-0 bg-card shadow-[inset_1px_0_0_var(--border)]'
                  : 'min-w-24 border-l border-border'} />
              )}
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
              const rowSelectionKey =
                selectionEnabled && !isSummaryRow && rowKeyField
                  ? String(row[rowKeyField])
                  : null;
              const isRowSelected = Boolean(rowSelectionKey && selectedRowKeys.has(rowSelectionKey));
              const canDetail = canShowRowDetail(row);
              const toggleRowOnClick = Boolean(rowSelectionKey && !canDetail);
              const rowKeyValue = rowKeyField ? String(row[rowKeyField]) : '';
              const stableRowKey =
                row.rowType === 'summary'
                  ? `summary-row-${rowIdx}`
                  : rowKeyField && row[rowKeyField] != null
                    ? String(row[rowKeyField])
                    : typeof row.id === 'string' || typeof row.id === 'number'
                      ? String(row.id)
                      : `data-row-${rowIdx}`;
              const hasOverrideValue = Boolean(
                editableRowValues && rowKeyValue && rowKeyValue in editableRowValues
              );
              return (
                <DataTableRow
                  key={stableRowKey}
                  row={row}
                  rowIdx={rowIdx}
                  columns={columns}
                  boolLabels={stableBoolLabels}
                  contentSized={contentSized}
                  selectionEnabled={selectionEnabled}
                  rowKeyField={rowKeyField}
                  rowSelectionKey={rowSelectionKey}
                  isRowSelected={isRowSelected}
                  toggleRowOnClick={toggleRowOnClick}
                  hasRowActions={hasRowActions}
                  canDetail={canDetail}
                  stickyActionColumn={stickyActionColumn}
                  rowDetailTooltip={rowDetailTooltip}
                  isSummaryRow={isSummaryRow}
                  summaryIndex={summaryIndex}
                  summarySpan={summarySpan}
                  summaryColumn={summaryColumn}
                  isIncompleteRequiredRow={isIncompleteRequiredRow}
                  editableParameter={editableParameter}
                  canEditParameter={canEditParameter}
                  isRowSaving={Boolean(editingRowKey && editingRowKey === rowKeyValue)}
                  overrideValue={hasOverrideValue ? editableRowValues![rowKeyValue] : undefined}
                  hasOverrideValue={hasOverrideValue}
                  numericColumnKeys={numericColumnKeys}
                  getStickyColumnClass={getStickyColumnClass}
                  onRowClick={onRowClick}
                  onRowDetailClick={handleRowDetailClick}
                  onRowSelectionChange={onRowSelectionChange}
                  renderRowActions={renderRowActions}
                  onEditableValueCommit={onEditableValueCommit}
                />
              );
            })}
          </>
        )}
      </TableBody>
    );
  }, [loading, skeletonRows, columns, numericColumnKeys, onRowClick, renderRowActions, hasRowActions, canShowRowDetail, summaryRows, sortedData,
    stableBoolLabels, getStickyColumnClass, contentSized, handleRowDetailClick, stickyActionColumn,
    rowDetailTooltip, selectionEnabled, rowKeyField, selectedRowKeys, onRowSelectionChange,
    editableParameter, canEditParameter, editableRowValues, onEditableValueCommit, editingRowKey]);

  return (
    <div ref={setContainerRefs} className="relative h-full min-h-0 min-w-0">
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
              {selectionEnabled && (
                <col style={{ width: SELECTION_COLUMN_WIDTH, minWidth: SELECTION_COLUMN_WIDTH }} />
              )}
              {columns.map((column) => {
                const isEditableCol = Boolean(
                  editableParameter && onEditableValueCommit && column.key === editableParameter.name
                );
                const colWidth = columnWidths?.[column.key]
                  ? columnWidths[column.key]
                  : getBaseColumnWidth(column);
                return (
                  <col
                    key={column.key}
                    style={{
                      width: isEditableCol ? `${Math.max(200, colWidth)}px` : `${colWidth}px`,
                      ...(isEditableCol ? { minWidth: 200 } : {}),
                    }}
                  />
                );
              })}
              {hasRowActions && (
                <col style={{ width: ACTION_COLUMN_WIDTH, minWidth: ACTION_COLUMN_WIDTH }} />
              )}
            </colgroup>
          )}
          <TableHeader
            className={
              stickyHeader ? '[&_th]:sticky [&_th]:top-0 [&_th]:z-10 [&_th]:bg-card' : undefined
            }
          >
            <TableRow>
              {selectionEnabled && (
                <TableHead className="w-10 min-w-10 text-center">
                  <Checkbox
                    checked={allPageRowsSelected}
                    ref={(element) => {
                      if (element) element.indeterminate = selectedPageCount > 0 && !allPageRowsSelected;
                    }}
                    onChange={(event) => onSelectAllRows?.(event.target.checked)}
                    aria-label={selectAllAriaLabel ?? getLocaleTexts().pages.dataViewer.population.selectAllVisible}
                  />
                </TableHead>
              )}
              {columns.map((col) => {
                const headerLabel = toSentenceCase(col.label);
                const accessibleHeaderLabel = col.headerAdornment
                  ? `${headerLabel} ${col.headerAdornment}`
                  : headerLabel;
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
                      <TruncatedCellContent>
                      {headerLabel}
                      </TruncatedCellContent>
                    </span>
                    {col.headerAdornment && (
                      <span className="shrink-0 print:hidden">{col.headerAdornment}</span>
                    )}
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
                        ? `${accessibleHeaderLabel}: ${sortLabels.descending}`
                        : sortDirection === 'desc'
                          ? `${accessibleHeaderLabel}: ${
                              persistentSortKeys.includes(col.key)
                                ? sortLabels.ascending
                                : sortLabels.unsorted
                            }`
                          : `${accessibleHeaderLabel}: ${sortLabels.ascending}`
                    }
                  >
                    {headerContent}
                  </button>
                ) : (
                  headerContent
                );

                const isPinnedRightEditableHead = Boolean(
                  editableParameter &&
                  onEditableValueCommit &&
                  col.key === editableParameter.name &&
                  !hasRowActions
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
                    className={`${contentSized && !isPinnedRightEditableHead ? 'max-w-0 overflow-hidden' : ''} ${getStickyColumnClass(col.key)} ${
                      isPinnedRightEditableHead
                        ? 'sticky right-0 top-0 z-30 min-w-[200px] bg-card shadow-[inset_1px_0_0_var(--border)]'
                        : ''
                    } ${sortDirection ? 'bg-primary/10 text-primary' : ''}`}
                  >
                    <span className="inline-flex max-w-full items-center gap-1.5">
                      {header}
                      {logicalRule}
                    </span>
                  </TableHead>
                );
              })}
              {hasRowActions && (
                <TableHead
                  data-action-column=""
                  style={{ zIndex: 30 }}
                  className={`${stickyActionColumn ? 'right-0 border-l-0 shadow-[inset_1px_0_0_var(--border)]' : 'border-l border-border'} sticky top-0 min-w-24 bg-card text-center`}
                >
                  {getLocaleTexts().pages.dataViewer.actions}
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          {tableBody}
        </Table>
      )}
    </div>
  );
}

export default React.memo(DataTable);
