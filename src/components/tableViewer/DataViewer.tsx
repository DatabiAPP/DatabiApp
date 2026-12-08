'use client';

import { useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import { DataPagination } from '@/components/dataPagination';
import DataTable, { type DataTableLayouts } from './DataTable';
import { useColumnSizing } from './DataViewerContext';

type DataViewerProps = Omit<ComponentProps<typeof DataTable>, 'columnLayoutCache' | 'onColumnLayoutCacheChange'> & {
  pagination: Omit<ComponentProps<typeof DataPagination>, 'disabled'>;
  stateContent?: ReactNode;
};

export default function DataViewer({
  pagination,
  stateContent,
  ...tableProps
}: DataViewerProps) {
  const columnSizing = useColumnSizing();
  const [columnLayoutCache, setColumnLayoutCache] = useState<DataTableLayouts>({});
  const boolLabels = useMemo(
    () => ({ true: tableProps.boolLabels.true, false: tableProps.boolLabels.false }),
    [tableProps.boolLabels.true, tableProps.boolLabels.false]
  );

  return (
    <div className="relative z-0 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-lg border" aria-busy={tableProps.loading}>
      {stateContent ?? (
        <div className="min-h-0 min-w-0 flex-1 overflow-auto">
          <DataTable
            fitContent
            contentSized
            {...tableProps}
            boolLabels={boolLabels}
            columnLayoutCache={columnLayoutCache}
            onColumnLayoutCacheChange={setColumnLayoutCache}
            fitColumnWidths={columnSizing?.fitted ?? tableProps.fitColumnWidths}
            stickyActionColumn={columnSizing?.stickyActionColumn ?? tableProps.stickyActionColumn}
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
