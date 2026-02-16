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
import { Database, AlertCircle } from 'lucide-react';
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
}

/**
 * Formatea el valor de una celda para mostrar.
 */
function formatCellValue(value: unknown, boolLabels: { true: string; false: string }): string {
  if (value === null || value === undefined) return '-';
  if (typeof value === 'boolean') return value ? boolLabels.true : boolLabels.false;
  if (value instanceof Date) return value.toLocaleDateString();
  if (typeof value === 'object') return JSON.stringify(value);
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
}: DataTableProps) {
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
            </TableRow>
          ))
        ) : (
          <>
            {data.map((row, rowIdx) => (
              <TableRow key={rowIdx}>
                {columns.map((col) => (
                  <TableCell key={col.key}>{formatCellValue(row[col.key], boolLabels)}</TableCell>
                ))}
              </TableRow>
            ))}

            {/* Filler row: ocupa el espacio restante para mantener la altura constante */}
            {columns.length > 0 && data.length < skeletonRows ? (
              <TableRow>
                <TableCell colSpan={columns.length} className="p-0 border-0">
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
