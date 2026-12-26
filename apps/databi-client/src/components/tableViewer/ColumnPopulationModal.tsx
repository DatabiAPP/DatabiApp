'use client';

import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { Database, Info, ListChecks, SquarePen, Table2 } from 'lucide-react';
import { toast } from 'sonner';
import type { VirtualParam } from '@ikxvxn/databi-sharedtypes';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { SeccionTitleGroup, SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { ActivityResourceLabel } from '@/components/logActivity/ActivityResourceLabel';
import { ReportControls, ReportControlsToggle } from '@/components/reports/ReportControls';
import { StatItem } from '@/components/statItem';
import ModalFooter from '@/components/appModals/ModalFooter';
import { SearchInput } from '@/components/searchInput';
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
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { ParamValueEditor } from '@/components/appModals/rowDetailModalComponents/ParamValueEditor';
import { GeoParamEditor } from '@/components/appModals/rowDetailModalComponents/GeoParamEditor';
import DataViewer from '@/components/tableViewer/DataViewer';
import { DataViewerProvider } from '@/components/tableViewer/DataViewerContext';
import { useTableViewer } from '@/hooks/useTableViewer';
import { useAppDispatch } from '@/hooks/useStore';
import { updateCachedRow } from '@/store/tableViewerSlice';
import { updateDataViewerParameterBatch } from '@/api/tableDataService';
import { getLocaleTexts } from '@/i18n';
import { normalizeTypedParameterValue } from '@/utils/parameterValue';
import type { TableColumn } from '@/types/tableViewer';

const ITEMS_PER_PAGE = 50;

export interface PopulationParameterOption {
  id: string;
  name: string;
  label?: string;
  parameterType: string;
  categories?: string[];
  discreteCount?: number;
}

interface ColumnPopulationModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  externalDbId: string;
  tableName: string;
  sourceKey?: number;
  parameters: PopulationParameterOption[];
  visibleColumns: TableColumn[];
  paramsLoading: boolean;
  dataSourceName: string;
  tableDisplayName: string;
}

function ColumnPopulationModalBody({
  externalDbId,
  tableName,
  sourceKey,
  parameters,
  visibleColumns,
  paramsLoading,
  controlsHidden,
  onClose,
}: Omit<ColumnPopulationModalProps, 'open' | 'onOpenChange' | 'dataSourceName' | 'tableDisplayName'> & {
  controlsHidden: boolean;
  onClose: () => void;
}) {
  const dispatch = useAppDispatch();
  const locale = getLocaleTexts();
  const pageTexts = locale.pages.dataViewer;
  const common = locale.common;
  const parameterSelectId = useId();
  const bulkValueId = useId();

  const [searchInput, setSearchInput] = useState('');
  const [selectedParameterId, setSelectedParameterId] = useState('');
  const [bulkValue, setBulkValue] = useState<unknown>(undefined);
  const [selectionMode, setSelectionMode] = useState<'include' | 'exclude'>('include');
  const [includedIds, setIncludedIds] = useState<Set<string>>(new Set());
  const [excludedIds, setExcludedIds] = useState<Set<string>>(new Set());
  const [rowOverrides, setRowOverrides] = useState<Record<string, unknown>>({});
  const [busy, setBusy] = useState(false);

  const viewerResult = useTableViewer({
    externalDbId,
    tableName,
    sourceKey,
    limit: ITEMS_PER_PAGE,
  });

  const applySearch = viewerResult.search;

  const clearSelection = useCallback(() => {
    setSelectionMode('include');
    setIncludedIds(new Set());
    setExcludedIds(new Set());
    setRowOverrides({});
  }, []);

  useEffect(() => {
    if (searchInput === viewerResult.searchQuery) return;
    const timer = setTimeout(() => {
      applySearch(searchInput);
      clearSelection();
    }, 400);
    return () => clearTimeout(timer);
  }, [applySearch, clearSelection, searchInput, viewerResult.searchQuery]);

  useEffect(() => {
    if (
      selectedParameterId &&
      !parameters.some((parameter) => parameter.id === selectedParameterId)
    ) {
      setSelectedParameterId('');
      setBulkValue(undefined);
      clearSelection();
    }
  }, [clearSelection, parameters, selectedParameterId]);

  const selectedParameter = useMemo(
    () => parameters.find((parameter) => parameter.id === selectedParameterId),
    [parameters, selectedParameterId]
  );

  const selectedParameterType = selectedParameter?.parameterType.toLowerCase() ?? '';
  const baseColumns = visibleColumns.length > 0 ? visibleColumns : viewerResult.columns;

  // Mueve la columna del parámetro seleccionado al final para fijarla a la derecha.
  const modalColumns = useMemo(() => {
    if (!selectedParameter) return baseColumns;
    const existing = baseColumns.find((column) => column.key === selectedParameter.name);
    const others = baseColumns.filter((column) => column.key !== selectedParameter.name);
    return [
      ...others,
      existing ?? {
        key: selectedParameter.name,
        label: selectedParameter.label ?? selectedParameter.name,
        type: selectedParameter.parameterType,
      },
    ];
  }, [baseColumns, selectedParameter]);

  const visibleSelectedRowKeys = useMemo(() => {
    if (!viewerResult.keyField) return new Set<string>();
    const next = new Set<string>();
    for (const row of viewerResult.data) {
      if (row.rowType === 'summary') continue;
      const rawKey = row[viewerResult.keyField];
      if (rawKey === null || rawKey === undefined) continue;
      const key = String(rawKey);
      const isSelected =
        selectionMode === 'exclude' ? !excludedIds.has(key) : includedIds.has(key);
      if (isSelected) next.add(key);
    }
    return next;
  }, [excludedIds, includedIds, selectionMode, viewerResult.data, viewerResult.keyField]);

  const selectedCount = useMemo(() => {
    if (selectionMode === 'exclude') {
      return Math.max(0, viewerResult.totalItems - excludedIds.size);
    }
    return includedIds.size;
  }, [excludedIds.size, includedIds.size, selectionMode, viewerResult.totalItems]);

  const handleRowOverride = useCallback(
    (rowKey: string, value: unknown) => {
      setRowOverrides((current) => ({ ...current, [rowKey]: value }));
      if (value !== undefined && value !== null && value !== '') {
        if (selectionMode === 'exclude') {
          setExcludedIds((current) => {
            if (!current.has(rowKey)) return current;
            const next = new Set(current);
            next.delete(rowKey);
            return next;
          });
        } else {
          setIncludedIds((current) => {
            if (current.has(rowKey)) return current;
            const next = new Set(current);
            next.add(rowKey);
            return next;
          });
        }
      }
    },
    [selectionMode]
  );

  const overrideEntries = useMemo(() => Object.entries(rowOverrides), [rowOverrides]);
  const hasBulkValue = bulkValue !== undefined && bulkValue !== '';
  const hasPendingChanges = Boolean(
    selectedParameter &&
      viewerResult.keyField &&
      (overrideEntries.length > 0 || (selectedCount > 0 && hasBulkValue))
  );

  const handleSave = useCallback(async () => {
    if (!selectedParameter || !viewerResult.keyField || !hasPendingChanges) return;
    setBusy(true);
    try {
      const keyField = viewerResult.keyField;
      const normalizedBulkValue = hasBulkValue
        ? normalizeTypedParameterValue(bulkValue, selectedParameter.parameterType)
        : null;
      const normalizedOverrides: Record<string, unknown> = {};
      for (const [rowKey, rawValue] of overrideEntries) {
        normalizedOverrides[rowKey] = normalizeTypedParameterValue(
          rawValue,
          selectedParameter.parameterType
        );
      }

      if (selectionMode === 'exclude' && hasBulkValue) {
        await updateDataViewerParameterBatch(
          externalDbId,
          tableName,
          selectedParameter.id,
          [],
          normalizedBulkValue,
          {
            applyToAll: true,
            excludedIds: [...excludedIds],
            search: viewerResult.searchQuery || undefined,
            recordValues:
              Object.keys(normalizedOverrides).length > 0 ? normalizedOverrides : undefined,
          }
        );
        viewerResult.refresh();
      } else {
        const bulkTargetKeys = hasBulkValue
          ? [...includedIds].filter((rowKey) => !(rowKey in normalizedOverrides))
          : [];
        const allTargetIds = [
          ...new Set([...bulkTargetKeys, ...Object.keys(normalizedOverrides)]),
        ];
        await updateDataViewerParameterBatch(
          externalDbId,
          tableName,
          selectedParameter.id,
          allTargetIds,
          normalizedBulkValue,
          {
            recordValues:
              Object.keys(normalizedOverrides).length > 0 ? normalizedOverrides : undefined,
          }
        );
        for (const rowKey of allTargetIds) {
          const finalValue = Object.prototype.hasOwnProperty.call(normalizedOverrides, rowKey)
            ? normalizedOverrides[rowKey]
            : normalizedBulkValue;
          dispatch(
            updateCachedRow({
              dbId: externalDbId,
              tableName,
              keyField,
              rowKey,
              values: { [selectedParameter.name]: finalValue },
            })
          );
        }
      }

      toast.success(pageTexts.population.savedSuccess);
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : pageTexts.errors.loadError);
    } finally {
      setBusy(false);
    }
  }, [
    bulkValue,
    dispatch,
    excludedIds,
    externalDbId,
    hasBulkValue,
    hasPendingChanges,
    includedIds,
    onClose,
    overrideEntries,
    pageTexts.errors.loadError,
    pageTexts.population.savedSuccess,
    selectedParameter,
    selectionMode,
    tableName,
    viewerResult,
  ]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <ReportControls
        id="column-population-controls"
        hidden={controlsHidden}
        hideHeader
        showText={locale.pages.clientReports.showControls}
        hideText={locale.pages.clientReports.hideControls}
      >
        <div className="flex flex-col gap-4 pb-1">
          <div className="flex shrink-0 flex-col gap-2">
            <SubseccionTitleGroup title={pageTexts.selectFilters} ordinal={1} balancedSpacing />
            <SearchInput
              value={searchInput}
              onChange={setSearchInput}
              placeholder={pageTexts.population.searchPlaceholder}
              ariaLabel={common.search}
              clearAriaLabel={common.ariaLabels.clearSearch}
            />
          </div>

          <div className="flex shrink-0 flex-col gap-2">
            <SubseccionTitleGroup title={pageTexts.population.stepTwoTitle} ordinal={2} balancedSpacing />

            <div className="grid shrink-0 gap-3 sm:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-1.5">
                <div className="flex h-5 items-center gap-1">
                  <Label htmlFor={parameterSelectId}>{pageTexts.population.parameter}</Label>
                </div>
                <Select
                  value={selectedParameterId || '__none__'}
                  onValueChange={(nextId) => {
                    setSelectedParameterId(nextId === '__none__' ? '' : nextId);
                    setBulkValue(undefined);
                    clearSelection();
                  }}
                  disabled={busy || paramsLoading}
                >
                  <SelectTrigger id={parameterSelectId} className="h-9 w-full">
                    <SelectValue placeholder={pageTexts.population.parameterPlaceholder} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">
                      {pageTexts.population.parameterPlaceholder}
                    </SelectItem>
                    {parameters.map((parameter) => (
                      <SelectItem key={parameter.id} value={parameter.id}>
                        {parameter.label ?? parameter.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex min-w-0 flex-col gap-1.5">
                <div className="flex h-5 items-center gap-1">
                  <Label htmlFor={bulkValueId}>{pageTexts.population.valuePlaceholder}</Label>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label={pageTexts.population.bulkValueHelpLabel}
                        className="inline-flex size-5 shrink-0 items-center justify-center rounded-sm text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Info className="size-3.5" aria-hidden="true" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="max-w-xs whitespace-normal">
                      <p>{pageTexts.population.bulkValueHelp}</p>
                    </TooltipContent>
                  </Tooltip>
                </div>

                {!selectedParameter ? (
                  <Input
                    id={bulkValueId}
                    value=""
                    placeholder={pageTexts.population.valuePlaceholder}
                    disabled
                  />
                ) : selectedParameterType === 'boolean' || selectedParameterType === 'bool' ? (
                  <Select
                    value={bulkValue === true ? 'true' : bulkValue === false ? 'false' : '__empty__'}
                    onValueChange={(val) =>
                      setBulkValue(val === '__empty__' ? undefined : val === 'true')
                    }
                    disabled={busy}
                  >
                    <SelectTrigger id={bulkValueId} className="h-9 w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__empty__">-</SelectItem>
                      <SelectItem value="true">{pageTexts.boolTrue}</SelectItem>
                      <SelectItem value="false">{pageTexts.boolFalse}</SelectItem>
                    </SelectContent>
                  </Select>
                ) : selectedParameterType === 'date' ? (
                  <DatePicker
                    id={bulkValueId}
                    value={typeof bulkValue === 'string' ? bulkValue : ''}
                    onChange={(iso) => setBulkValue(iso || undefined)}
                    clearable
                    disabled={busy}
                    className="w-full"
                  />
                ) : selectedParameterType === 'geolocation' ? (
                  <GeoParamEditor
                    value={bulkValue}
                    onChange={(districtId) => setBulkValue(districtId)}
                    disabled={busy}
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
                    disabled={busy}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      </ReportControls>

      <DataViewer
        columns={modalColumns}
        data={viewerResult.data}
        pageSize={ITEMS_PER_PAGE}
        totalItems={viewerResult.totalItems}
        loading={viewerResult.loading}
        emptyText={pageTexts.noData}
        loadingText={pageTexts.loadingText}
        errorText={
          viewerResult.error
            ? `${pageTexts.errors.loadError}: ${viewerResult.error}`
            : undefined
        }
        boolLabels={{ true: pageTexts.boolTrue, false: pageTexts.boolFalse }}
        layoutKey={`population-modal:${externalDbId}:${tableName}`}
        fitColumnWidths={false}
        population={
          viewerResult.keyField
            ? {
                parameters,
                loading: paramsLoading,
                selectedParameterId,
                onParameterChange: (parameterId) => {
                  setSelectedParameterId(parameterId);
                  setBulkValue(undefined);
                  clearSelection();
                },
                rowKeyField: viewerResult.keyField,
                selectedRowKeys: visibleSelectedRowKeys,
                onRowSelectionChange: (rowKey, selected) => {
                  if (selectionMode === 'exclude') {
                    setExcludedIds((current) => {
                      const next = new Set(current);
                      if (selected) next.delete(rowKey);
                      else next.add(rowKey);
                      return next;
                    });
                  } else {
                    setIncludedIds((current) => {
                      const next = new Set(current);
                      if (selected) next.add(rowKey);
                      else next.delete(rowKey);
                      return next;
                    });
                  }
                  if (!selected) {
                    setRowOverrides((current) => {
                      if (!(rowKey in current)) return current;
                      const next = { ...current };
                      delete next[rowKey];
                      return next;
                    });
                  }
                },
                onSelectAllRows: (selected) => {
                  if (selected) {
                    setSelectionMode('exclude');
                    setExcludedIds(new Set());
                    setIncludedIds(new Set());
                  } else {
                    clearSelection();
                  }
                },
                onCellCommit: handleRowOverride,
                editableRowValues: rowOverrides,
                hideToolbar: true,
                busy,
                labels: {
                  parameter: pageTexts.population.parameter,
                  parameterPlaceholder: pageTexts.population.parameterPlaceholder,
                  applyValue: pageTexts.population.applyValue,
                  applying: pageTexts.population.applying,
                  loading: pageTexts.population.loading,
                  selected: pageTexts.population.selected,
                  valuePlaceholder: pageTexts.population.valuePlaceholder,
                },
              }
            : undefined
        }
        pagination={{
          currentPage: viewerResult.page,
          totalPages: viewerResult.totalPages,
          onPageChange: viewerResult.goToPage,
          ariaLabel: pageTexts.pagination.ariaLabel,
          previousText: common.previous,
          nextText: common.next,
          goToPageText: common.ariaLabels.goToPage,
        }}
      />

      <ModalFooter
        leadingContent={
          <StatItem icon={ListChecks} iconTooltip={pageTexts.population.selectedCountTooltip}>
            {viewerResult.totalItems > 0
              ? `${selectedCount} / ${viewerResult.totalItems}`
              : selectedCount}
          </StatItem>
        }
        secondaryText={common.cancel}
        onSecondary={onClose}
        secondaryDisabled={busy}
        primaryText={common.save}
        onPrimary={() => void handleSave()}
        primaryLoading={busy}
        primaryDisabled={busy || !hasPendingChanges}
      />
    </div>
  );
}

export function ColumnPopulationModal({
  open,
  onOpenChange,
  externalDbId,
  tableName,
  sourceKey,
  parameters,
  visibleColumns,
  paramsLoading,
  dataSourceName,
  tableDisplayName,
}: ColumnPopulationModalProps) {
  const locale = getLocaleTexts();
  const pageTexts = locale.pages.dataViewer;
  const activityTexts = locale.pages.activityRecords;
  const [controlsHidden, setControlsHidden] = useState(false);
  const srDescription =
    [dataSourceName, tableDisplayName].filter(Boolean).join(' · ') ||
    pageTexts.specificColumnDescription;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) setControlsHidden(false);
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="general-modal-container flex h-[90vh] max-h-[90vh] w-[95vw] flex-col overflow-hidden sm:w-full sm:max-w-4xl">
        <DialogHeader className="shrink-0 [&>div>div]:h-auto [&_h2]:break-words">
          <DialogTitle className="sr-only">{pageTexts.specificColumnModalTitle}</DialogTitle>
          <DialogDescription className="sr-only">{srDescription}</DialogDescription>
          <SeccionTitleGroup
            title={pageTexts.specificColumnModalTitle}
            Icon={SquarePen}
            description={
              <ActivityResourceLabel
                contextOnly
                showContextValues
                icon={SquarePen}
                dataSourceIcon={Database}
                tableIcon={Table2}
                reportIcon={Table2}
                dataSource={dataSourceName || undefined}
                table={tableDisplayName || undefined}
                dataSourceTooltip={activityTexts.dataSource}
                tableTooltip={activityTexts.table}
                reportTooltip={activityTexts.report}
              />
            }
            descriptionAction={
              <ReportControlsToggle
                controlsId="column-population-controls"
                hidden={controlsHidden}
                showText={locale.pages.clientReports.showControls}
                hideText={locale.pages.clientReports.hideControls}
                onToggle={() => setControlsHidden((current) => !current)}
              />
            }
          />
        </DialogHeader>
        {open && externalDbId && tableName ? (
          <DataViewerProvider key={`${externalDbId}:${tableName}`}>
            <ColumnPopulationModalBody
              externalDbId={externalDbId}
              tableName={tableName}
              sourceKey={sourceKey}
              parameters={parameters}
              visibleColumns={visibleColumns}
              paramsLoading={paramsLoading}
              controlsHidden={controlsHidden}
              onClose={() => onOpenChange(false)}
            />
          </DataViewerProvider>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
