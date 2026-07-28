'use client';

import React from 'react';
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
import { EmptyState } from '@/components/emptyState';
import { Database, AlertCircle, Eye } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import type { TableColumn } from '@/types/tableViewer';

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
}

/**
 * Formatea el valor de una celda para mostrar.
 */
function formatCellValue(value: unknown, boolLabels: { true: string; false: string }): string {
  if (value === null || value === undefined) return '-';

  if (typeof value === 'boolean') {
    return value ? boolLabels.true : boolLabels.false;
  }

  if (typeof value === 'number' || typeof value === 'string') {
    return String(value);
  }

  if (value instanceof Date) {
    return value.toLocaleDateString();
  }

  if (Array.isArray(value)) {
    return value.map((item) => formatCellValue(item, boolLabels)).join(', ');
  }

  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if ('value' in record && Object.keys(record).length === 1) {
      return formatCellValue(record.value, boolLabels);
    }

    if ('name' in record && typeof record.name === 'string') {
      return record.name;
    }

    return JSON.stringify(value);
  }

  return String(value);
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
}: DataTableProps) {
  // Función reutilizable para manejar detalle de fila
  const handleRowDetailClick = React.useCallback(
    (e: React.MouseEvent, row: Record<string, unknown>) => {
      e.stopPropagation();
      onRowDetail?.(row);
    },
    [onRowDetail]
  );
  // Primera carga: mostrar estado de carga con ícono
  if (loading && columns.length === 0) {
    return (
      <div className="h-full flex items-center justify-center p-8">
        <EmptyState icon={<Spinner className="size-8" />} text={loadingText} />
      </div>
    );
  }

  // Mostrar error si existe
  if (errorText) {
    return (
      <div className="h-full flex items-center justify-center p-8">
        <EmptyState icon={<AlertCircle />} text={errorText} />
      </div>
    );
  }

  // Sin datos después de cargar (solo si no estamos cargando)
  if (!loading && data.length === 0 && columns.length > 0) {
    return (
      <div className="h-full flex items-center justify-center p-8">
        <EmptyState text={emptyText} icon={<Database />} />
      </div>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          {loading && columns.length === 0
            ? // Skeleton headers durante primera carga
              Array.from({ length: 5 }).map((_, i) => (
                <TableHead key={`skeleton-head-${i}`}>
                  <Skeleton className="h-4 w-20" />
                </TableHead>
              ))
            : columns.map((col) => (
                <TableHead key={col.key}>
                  {loading ? <Skeleton className="h-4 w-20" /> : col.label}
                </TableHead>
              ))}
          {onRowDetail && <TableHead className="w-10 text-center">Acciones</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {loading ? (
          Array.from({ length: skeletonRows }).map((_, rowIdx) => (
            <TableRow key={`skeleton-${rowIdx}`}>
              {columns.map((col) => (
                <TableCell key={col.key}>
                  <Skeleton className="h-5 w-full" />
                </TableCell>
              ))}
              {onRowDetail && <TableCell className="w-10" />}
            </TableRow>
          ))
        ) : (
          <>
            {data.map((row, rowIdx) => (
              <TableRow
                key={rowIdx}
                className="cursor-pointer hover:bg-primary/10 transition-colors"
                onClick={() => onRowDetail?.(row)}
              >
                {columns.map((col) => (
                  <TableCell key={col.key}>{formatCellValue(row[col.key], boolLabels)}</TableCell>
                ))}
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
            ))}

            {columns.length > 0 && data.length < skeletonRows ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length + (onRowDetail ? 1 : 0)}
                  className="p-0 border-0"
                >
                  <div style={{ height: `${(skeletonRows - data.length) * 37}px` }} />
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
