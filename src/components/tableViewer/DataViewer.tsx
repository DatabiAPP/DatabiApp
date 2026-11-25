'use client';

import type { ComponentProps, ReactNode } from 'react';
import { DataPagination } from '@/components/dataPagination';
import DataTable from './DataTable';
import { useColumnSizing } from './DataViewerContext';

type DataViewerProps = ComponentProps<typeof DataTable> & {
  pagination: Omit<ComponentProps<typeof DataPagination>, 'disabled'>;
  stateContent?: ReactNode;
};

export default function DataViewer({
  pagination,
  stateContent,
  ...tableProps
}: DataViewerProps) {
  const columnSizing = useColumnSizing();

  return (
    <div className="relative z-0 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-lg border" aria-busy={tableProps.loading}>
      {stateContent ?? (
        <div className="min-h-0 min-w-0 flex-1 overflow-auto">
          <DataTable
            fitContent
            contentSized
            {...tableProps}
            fitColumnWidths={columnSizing?.fitted ?? tableProps.fitColumnWidths}
          />
        </div>
      )}
      <div className="shrink-0">
        <DataPagination
          {...pagination}
          totalPages={Math.max(1, pagination.totalPages)}
          disabled={tableProps.loading || pagination.totalPages <= 1}
        />
      </div>
    </div>
  );
}
