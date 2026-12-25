'use client';

import { useId, useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import type { VirtualParam } from '@ikxvxn/databi-sharedtypes';
import { DataPagination } from '@/components/dataPagination';
import DataTable, { type DataTableLayouts } from './DataTable';
import { useColumnSizing } from './DataViewerContext';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ParamValueEditor } from '@/components/appModals/rowDetailModalComponents/ParamValueEditor';
import { GeoParamEditor } from '@/components/appModals/rowDetailModalComponents/GeoParamEditor';
import ConfirmModal, { ConfirmModalIntent } from '@/components/appModals/ConfirmModal';
import { normalizeTypedParameterValue } from '@/utils/parameterValue';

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
    onCellCommit: (rowKey: string, value: unknown) => Promise<void> | void;
    onApplyValue?: (value: unknown) => Promise<void>;
    editableRowValues?: Record<string, unknown>;
    hideToolbar?: boolean;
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
  const parameterSelectId = useId();
  const valueControlId = useId();
  const [bulkValue, setBulkValue] = useState<unknown>(undefined);
  const [pendingBulkValue, setPendingBulkValue] = useState<unknown>(null);
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);
  const selectedParameterType = selectedParameter?.parameterType.toLowerCase() ?? '';
  const applyBulkValue = () => {
    setPendingBulkValue(normalizeTypedParameterValue(bulkValue, selectedParameterType));
    setBulkConfirmOpen(true);
  };

  return (
    <div className="relative z-0 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-lg border" aria-busy={tableProps.loading}>
      {population?.loading && !population?.hideToolbar ? (
        <div className="border-b bg-muted/20 px-3 py-2 text-sm text-muted-foreground" role="status">
          {population.labels.loading}
        </div>
      ) : populationAvailable && population && !population.hideToolbar && (
        <div className="flex flex-wrap items-end gap-3 border-b bg-muted/20 p-3">
          <div className="flex min-w-52 flex-col gap-1.5">
            <Label htmlFor={parameterSelectId}>{population.labels.parameter}</Label>
            <Select
              value={population.selectedParameterId || '__none__'}
              onValueChange={(nextId) => {
                setBulkValue(undefined);
                population.onParameterChange(nextId === '__none__' ? '' : nextId);
              }}
              disabled={population.busy}
            >
              <SelectTrigger id={parameterSelectId} className="h-9 min-w-52">
                <SelectValue placeholder={population.labels.parameterPlaceholder} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">{population.labels.parameterPlaceholder}</SelectItem>
                {population.parameters.map((parameter) => (
                  <SelectItem key={parameter.id} value={parameter.id}>
                    {parameter.label ?? parameter.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex min-w-48 flex-col gap-1.5">
            <Label htmlFor={valueControlId}>{population.labels.valuePlaceholder}</Label>
            {!selectedParameter ? (
              <Input
                id={valueControlId}
                value=""
                placeholder={population.labels.valuePlaceholder}
                disabled
              />
            ) : selectedParameterType === 'boolean' || selectedParameterType === 'bool' ? (
              <Select
                value={bulkValue === true ? 'true' : bulkValue === false ? 'false' : '__empty__'}
                onValueChange={(val) =>
                  setBulkValue(val === '__empty__' ? undefined : val === 'true')
                }
                disabled={population.busy}
              >
                <SelectTrigger id={valueControlId} className="h-9 min-w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__empty__">-</SelectItem>
                  <SelectItem value="true">{boolLabels.true}</SelectItem>
                  <SelectItem value="false">{boolLabels.false}</SelectItem>
                </SelectContent>
              </Select>
            ) : selectedParameterType === 'date' ? (
              <DatePicker
                id={valueControlId}
                value={typeof bulkValue === 'string' ? bulkValue : ''}
                onChange={(iso) => setBulkValue(iso || undefined)}
                clearable
                disabled={population.busy}
              />
            ) : selectedParameterType === 'geolocation' ? (
              <GeoParamEditor
                value={bulkValue}
                onChange={(districtId) => setBulkValue(districtId)}
                disabled={population.busy}
              />
            ) : (
              <ParamValueEditor
                vp={{
                  id: selectedParameter.id,
                  name: selectedParameter.name,
                  parameterType: selectedParameter.parameterType,
                  categories: selectedParameter.categories,
                  discreteCount: selectedParameter.discreteCount,
                } as VirtualParam}
                value={bulkValue}
                onChange={setBulkValue}
                disabled={population.busy}
              />
            )}
          </div>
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
            editableRowValues={populationAvailable ? population?.editableRowValues : undefined}
            onEditableValueCommit={populationAvailable ? population?.onCellCommit : undefined}
            editingRowKey={populationAvailable ? population?.editingRowKey : undefined}
          />
        </div>
      )}
      {populationAvailable && population && !population.hideToolbar && population.onApplyValue && (
        <ConfirmModal
          open={bulkConfirmOpen}
          onOpenChange={setBulkConfirmOpen}
          intent={ConfirmModalIntent.Action}
          title={population.labels.applyValue}
          description={population.labels.selected(population.selectedRowKeys.size)}
          confirmText={population.labels.applyValue}
          onConfirm={() => population.onApplyValue?.(pendingBulkValue)}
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
