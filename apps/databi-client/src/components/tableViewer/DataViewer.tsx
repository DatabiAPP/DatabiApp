'use client';

import { useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import { DataPagination } from '@/components/dataPagination';
import DataTable, { type DataTableLayouts } from './DataTable';
import { useColumnSizing } from './DataViewerContext';
import { Button } from '@/components/ui/button';
import ConfirmModal, { ConfirmModalIntent } from '@/components/appModals/ConfirmModal';

type DataViewerProps = Omit<ComponentProps<typeof DataTable>, 'columnLayoutCache' | 'onColumnLayoutCacheChange'> & {
  pagination: Omit<ComponentProps<typeof DataPagination>, 'disabled'>;
  stateContent?: ReactNode;
  incremental?: boolean;
  onLoadMore?: () => void;
  population?: {
    parameters: Array<{
      id: string;
      name: string;
      label?: string;
      parameterType: string;
      categories?: string[];
      discreteCount?: number;
    }>;
    selectedParameterId: string;
    onParameterChange: (parameterId: string) => void;
    rowKeyField: string;
    selectedRowKeys: Set<string>;
    onRowSelectionChange: (rowKey: string, selected: boolean) => void;
    onSelectAllRows: (selected: boolean) => void;
    onCellCommit: (rowKey: string, value: unknown) => Promise<void>;
    onApplyValue: (value: unknown) => Promise<void>;
    busy: boolean;
    loading: boolean;
    editingRowKey?: string | null;
    labels: {
      parameter: string;
      parameterPlaceholder: string;
      applyValue: string;
      applying: string;
      loading: string;
      selected: (count: number) => string;
      valuePlaceholder: string;
    };
  };
};

export default function DataViewer({
  pagination,
  stateContent,
  population,
  incremental = false,
  onLoadMore,
  ...tableProps
}: DataViewerProps) {
  const columnSizing = useColumnSizing();
  const [columnLayoutCache, setColumnLayoutCache] = useState<DataTableLayouts>({});
  const boolLabels = useMemo(
    () => ({ true: tableProps.boolLabels.true, false: tableProps.boolLabels.false }),
    [tableProps.boolLabels.true, tableProps.boolLabels.false]
  );
  const populationAvailable = Boolean(population && !population.loading && population.parameters.length);
  const selectedParameter = population?.parameters.find(
    (parameter) => parameter.id === population.selectedParameterId
  );
  const [bulkValue, setBulkValue] = useState('');
  const [pendingBulkValue, setPendingBulkValue] = useState<unknown>(null);
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);
  const selectedParameterType = selectedParameter?.parameterType.toLowerCase() ?? '';
  const applyBulkValue = () => {
    let value: unknown = bulkValue;
    if (bulkValue === '') value = null;
    else if (selectedParameterType.includes('numeric')) value = Number(bulkValue);
    else if (selectedParameterType === 'boolean' || selectedParameterType === 'bool') {
      value = bulkValue === 'true';
    }
    setPendingBulkValue(value);
    setBulkConfirmOpen(true);
  };

  return (
    <div className="relative z-0 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-lg border" aria-busy={tableProps.loading}>
      {population?.loading ? (
        <div className="border-b bg-muted/20 px-3 py-2 text-sm text-muted-foreground" role="status">
          {population.labels.loading}
        </div>
      ) : populationAvailable && population && (
        <div className="flex flex-wrap items-end gap-3 border-b bg-muted/20 p-3">
          <label className="grid gap-1 text-sm">
            <span>{population.labels.parameter}</span>
            <select
              className="h-9 min-w-52 rounded-md border border-input bg-background px-2"
              value={population.selectedParameterId}
              onChange={(event) => population.onParameterChange(event.target.value)}
              disabled={population.busy}
            >
              <option value="">{population.labels.parameterPlaceholder}</option>
              {population.parameters.map((parameter) => (
                <option key={parameter.id} value={parameter.id}>
                  {parameter.label ?? parameter.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid min-w-48 gap-1 text-sm">
            <span>{population.labels.valuePlaceholder}</span>
            {selectedParameter?.categories?.length ? (
              <select
                className="h-9 rounded-md border border-input bg-background px-2"
                value={bulkValue}
                onChange={(event) => setBulkValue(event.target.value)}
                disabled={population.busy}
              >
                <option value="">-</option>
                {selectedParameter.categories.map((category) => (
                  <option key={category} value={category}>{category}</option>
                ))}
              </select>
            ) : selectedParameterType === 'boolean' || selectedParameterType === 'bool' ? (
              <select
                className="h-9 rounded-md border border-input bg-background px-2"
                value={bulkValue}
                onChange={(event) => setBulkValue(event.target.value)}
                disabled={population.busy}
              >
                <option value="">-</option>
                <option value="true">{boolLabels.true}</option>
                <option value="false">{boolLabels.false}</option>
              </select>
            ) : (
              <input
                className="h-9 rounded-md border border-input bg-background px-2"
                type={selectedParameterType.includes('numeric') ? 'number' : selectedParameterType.includes('date') ? 'date' : 'text'}
                value={bulkValue}
                onChange={(event) => setBulkValue(event.target.value)}
                disabled={population.busy || !selectedParameter}
              />
            )}
          </label>
          <Button
            type="button"
            onClick={applyBulkValue}
            disabled={population.busy || !selectedParameter || population.selectedRowKeys.size === 0}
          >
            {population.busy ? population.labels.applying : population.labels.applyValue}
          </Button>
          <span className="text-sm text-muted-foreground">
            {population.labels.selected(population.selectedRowKeys.size)}
          </span>
        </div>
      )}
      {stateContent ?? (
        <div
          className="min-h-0 min-w-0 flex-1 overflow-auto"
          onScroll={incremental && onLoadMore ? (event) => {
            const target = event.currentTarget;
            if (
              target.scrollHeight - target.scrollTop - target.clientHeight < 160 &&
              !tableProps.loading
            ) {
              onLoadMore();
            }
          } : undefined}
        >
          <DataTable
            fitContent
            contentSized
            {...tableProps}
            boolLabels={boolLabels}
            columnLayoutCache={columnLayoutCache}
            onColumnLayoutCacheChange={setColumnLayoutCache}
            fitColumnWidths={columnSizing?.fitted ?? tableProps.fitColumnWidths}
            stickyActionColumn={columnSizing?.stickyActionColumn ?? tableProps.stickyActionColumn}
            rowKeyField={populationAvailable ? population?.rowKeyField : undefined}
            selectedRowKeys={populationAvailable ? population?.selectedRowKeys : undefined}
            onRowSelectionChange={populationAvailable ? population?.onRowSelectionChange : undefined}
            onSelectAllRows={populationAvailable ? population?.onSelectAllRows : undefined}
            editableParameter={selectedParameter}
            onEditableValueCommit={populationAvailable ? population?.onCellCommit : undefined}
            editingRowKey={populationAvailable ? population?.editingRowKey : undefined}
          />
        </div>
      )}
      {populationAvailable && population && (
        <ConfirmModal
          open={bulkConfirmOpen}
          onOpenChange={setBulkConfirmOpen}
          intent={ConfirmModalIntent.Action}
          title={population.labels.applyValue}
          description={population.labels.selected(population.selectedRowKeys.size)}
          confirmText={population.labels.applyValue}
          onConfirm={() => population.onApplyValue(pendingBulkValue)}
        />
      )}
      {!incremental && <div className="shrink-0">
        <DataPagination
          {...pagination}
          totalPages={Math.max(1, pagination.totalPages)}
          disabled={tableProps.loading || pagination.totalPages <= 1}
        />
      </div>}
    </div>
  );
}
