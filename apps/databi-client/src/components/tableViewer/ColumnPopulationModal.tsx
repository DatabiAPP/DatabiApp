'use client';

import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { Database, FilterX, Info, ListChecks, SquarePen, Table2 } from 'lucide-react';
import { toast } from 'sonner';
import { CUSTOMER_COUNTRY_PARAM } from '@ikxvxn/databi-sharedtypes';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ActionButton } from '@/components/ui/action-button';
import { SeccionTitleGroup, SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { ActivityResourceLabel } from '@/components/logActivity/ActivityResourceLabel';
import { ReportControls, ReportControlsToggle } from '@/components/reports/ReportControls';
import { StatItem } from '@/components/statItem';
import ModalFooter from '@/components/appModals/ModalFooter';
import { SearchInput } from '@/components/searchInput';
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
import { ParameterFieldControl } from '@/components/appModals/rowDetailModalComponents/ParamValueEditor';
import DataViewer from '@/components/tableViewer/DataViewer';
import { DataViewerProvider } from '@/components/tableViewer/DataViewerContext';
import { useTableViewer } from '@/hooks/useTableViewer';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { fetchCountries, selectCountries } from '@/store/countrySlice';
import { invalidateTableData } from '@/store/tableViewerSlice';
import { updateDataViewerParameterBatch } from '@/api/tableDataService';
import { getLocaleTexts } from '@/i18n';
import { normalizeTypedParameterValue } from '@/utils/parameterValue';
import type { RequiredParameterStatus, TableColumn } from '@/types/tableViewer';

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
  pageSize?: number;
  initialPage?: number;
  initialSearchQuery?: string;
  initialIncompleteOnly?: boolean;
  initialMissingRequiredParameter?: string;
  initialParameterId?: string;
  parameters: PopulationParameterOption[];
  visibleColumns: TableColumn[];
  paramsLoading: boolean;
  dataSourceName: string;
  tableDisplayName: string;
  requiredParameterStatus?: RequiredParameterStatus;
}

function ColumnPopulationModalBody({
  externalDbId,
  tableName,
  sourceKey,
  pageSize = ITEMS_PER_PAGE,
  initialPage = 1,
  initialSearchQuery = '',
  initialIncompleteOnly = false,
  initialMissingRequiredParameter = '',
  initialParameterId = '',
  parameters,
  visibleColumns,
  paramsLoading,
  requiredParameterStatus: initialRequiredParameterStatus,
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
  const searchInputId = useId();

  const [searchInput, setSearchInput] = useState(initialSearchQuery);
  const [incompleteOnly, setIncompleteOnly] = useState(initialIncompleteOnly);
  const [missingRequiredParameter, setMissingRequiredParameter] = useState(
    initialMissingRequiredParameter
  );
  const [lastRequiredStatus, setLastRequiredStatus] = useState<RequiredParameterStatus | undefined>(
    initialRequiredParameterStatus
  );
  const [selectedParameterId, setSelectedParameterId] = useState(initialParameterId);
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
    initialPage,
    initialSearchQuery,
    limit: pageSize,
    incompleteOnly: incompleteOnly || undefined,
    missingRequiredParameter: missingRequiredParameter || undefined,
    isolated: true,
  });

  useEffect(() => {
    const nextStatus = viewerResult.requiredParameterStatus;
    if (!nextStatus) return;
    setLastRequiredStatus((prev) =>
      prev && JSON.stringify(prev) === JSON.stringify(nextStatus) ? prev : nextStatus
    );
  }, [viewerResult.requiredParameterStatus]);

  const requiredParameterStatus =
    viewerResult.requiredParameterStatus ?? lastRequiredStatus ?? initialRequiredParameterStatus;
  const requiredParameterNames = useMemo(
    () => requiredParameterStatus?.requiredParameterNames ?? [],
    [requiredParameterStatus?.requiredParameterNames]
  );
  const missingRequiredParameterCounts = useMemo(
    () => requiredParameterStatus?.missingRequiredParameterCounts ?? {},
    [requiredParameterStatus?.missingRequiredParameterCounts]
  );

  useEffect(() => {
    if (
      missingRequiredParameter &&
      (!requiredParameterNames.includes(missingRequiredParameter) ||
        (requiredParameterStatus?.missingRequiredParameterCounts !== undefined &&
          (requiredParameterStatus.missingRequiredParameterCounts[missingRequiredParameter] ?? 0) === 0))
    ) {
      setMissingRequiredParameter('');
      viewerResult.goToPage(1);
    }
    if (incompleteOnly && requiredParameterNames.length === 0) {
      setIncompleteOnly(false);
      viewerResult.goToPage(1);
    }
  }, [
    incompleteOnly,
    missingRequiredParameter,
    requiredParameterNames,
    requiredParameterStatus?.missingRequiredParameterCounts,
    viewerResult,
  ]);

  const hasFilters = Boolean(searchInput.trim());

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

  const isCountryParameter =
    selectedParameter?.name.trim().toLowerCase() === CUSTOMER_COUNTRY_PARAM.toLowerCase();
  const countries = useAppSelector(selectCountries);
  useEffect(() => {
    if (isCountryParameter) void dispatch(fetchCountries());
  }, [dispatch, isCountryParameter]);
  const countryNamesByCode = useMemo(
    () => new Map(countries.map((country) => [country.code, country.name])),
    [countries]
  );

  const baseColumns = visibleColumns.length > 0 ? visibleColumns : viewerResult.columns;

  // Mueve la columna del parámetro seleccionado al final para fijarla a la derecha.
  const modalColumns = useMemo(() => {
    if (!selectedParameter) return baseColumns;
    const existing = baseColumns.find((column) => column.key === selectedParameter.name);
    const others = baseColumns.filter((column) => column.key !== selectedParameter.name);
    const targetColumn: TableColumn = existing ?? {
      key: selectedParameter.name,
      label: selectedParameter.label ?? selectedParameter.name,
      type: selectedParameter.parameterType,
    };
    const resolvedTarget: TableColumn = isCountryParameter
      ? {
          ...targetColumn,
          render: (value) => {
            if (value === null || value === undefined || value === '') return '-';
            const code = String(value);
            return countryNamesByCode.get(code) ?? code;
          },
        }
      : targetColumn;
    return [...others, resolvedTarget];
  }, [baseColumns, countryNamesByCode, isCountryParameter, selectedParameter]);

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
            incompleteOnly: incompleteOnly || undefined,
            missingRequiredParameter: missingRequiredParameter || undefined,
            recordValues:
              Object.keys(normalizedOverrides).length > 0 ? normalizedOverrides : undefined,
          }
        );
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
      }

      dispatch(invalidateTableData({ dbId: externalDbId, tableName }));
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
    incompleteOnly,
    missingRequiredParameter,
    onClose,
    overrideEntries,
    pageTexts.errors.loadError,
    pageTexts.population.savedSuccess,
    selectedParameter,
    selectionMode,
    tableName,
    viewerResult,
  ]);

  const handlePopulationParameterChange = useCallback(
    (parameterId: string) => {
      setSelectedParameterId(parameterId);
      setBulkValue(undefined);
      clearSelection();
    },
    [clearSelection]
  );

  const handleRowSelectionChange = useCallback(
    (rowKey: string, selected: boolean) => {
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
    [selectionMode]
  );

  const handleSelectAllRows = useCallback(
    (selected: boolean) => {
      if (selected) {
        setSelectionMode('exclude');
        setExcludedIds(new Set());
        setIncludedIds(new Set());
      } else {
        clearSelection();
      }
    },
    [clearSelection]
  );

  const populationConfig = useMemo(
    () =>
      viewerResult.keyField
        ? {
            parameters,
            loading: paramsLoading,
            selectedParameterId,
            onParameterChange: handlePopulationParameterChange,
            rowKeyField: viewerResult.keyField,
            selectedRowKeys: visibleSelectedRowKeys,
            onRowSelectionChange: handleRowSelectionChange,
            onSelectAllRows: handleSelectAllRows,
            onCellCommit: handleRowOverride,
            editableRowValues: rowOverrides,
            hideToolbar: true,
            busy,
            externalDbId,
            tableName,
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
        : undefined,
    [
      busy,
      externalDbId,
      handlePopulationParameterChange,
      handleRowOverride,
      handleRowSelectionChange,
      handleSelectAllRows,
      pageTexts.population,
      parameters,
      paramsLoading,
      rowOverrides,
      selectedParameterId,
      tableName,
      viewerResult.keyField,
      visibleSelectedRowKeys,
    ]
  );

  const paginationConfig = useMemo(
    () => ({
      currentPage: viewerResult.page,
      totalPages: viewerResult.totalPages,
      onPageChange: viewerResult.goToPage,
      ariaLabel: pageTexts.pagination.ariaLabel,
      previousText: common.previous,
      nextText: common.next,
      goToPageText: common.ariaLabels.goToPage,
    }),
    [
      common.ariaLabels.goToPage,
      common.next,
      common.previous,
      pageTexts.pagination.ariaLabel,
      viewerResult.goToPage,
      viewerResult.page,
      viewerResult.totalPages,
    ]
  );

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
          <div className="flex shrink-0 flex-col">
            <SubseccionTitleGroup title={pageTexts.selectFilters} ordinal={1} balancedSpacing />
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
              <div className="flex min-w-0 flex-col gap-1.5">
                <div className="flex h-5 items-center">
                  <Label htmlFor={searchInputId}>{common.search}</Label>
                </div>
                <SearchInput
                  id={searchInputId}
                  value={searchInput}
                  onChange={setSearchInput}
                  placeholder={pageTexts.population.searchPlaceholder}
                  ariaLabel={common.search}
                  clearAriaLabel={common.ariaLabels.clearSearch}
                />
              </div>
              <Tooltip>
                <TooltipTrigger asChild>
                  <ActionButton
                    type="button"
                    variant="outline"
                    color="danger"
                    icon={<FilterX />}
                    disabled={!hasFilters || busy}
                    onClick={() => {
                      setSearchInput('');
                      applySearch('');
                      clearSelection();
                      viewerResult.goToPage(1);
                    }}
                    aria-label={locale.pages.authorizationAdmin.clearFilters}
                  />
                </TooltipTrigger>
                <TooltipContent side="top">
                  {locale.pages.authorizationAdmin.clearFilters}
                </TooltipContent>
              </Tooltip>
            </div>
          </div>

          <div className="flex shrink-0 flex-col border-t border-border pt-3">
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
                    {parameters.map((parameter) => {
                      const pendingCount = requiredParameterNames.includes(parameter.name)
                        ? (missingRequiredParameterCounts[parameter.name] ?? 0)
                        : 0;
                      return (
                        <SelectItem
                          key={parameter.id}
                          value={parameter.id}
                          trailing={pendingCount > 0 ? pendingCount : undefined}
                        >
                          {parameter.label ?? parameter.name}
                        </SelectItem>
                      );
                    })}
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
                ) : (
                  <ParameterFieldControl
                    id={bulkValueId}
                    parameter={selectedParameter}
                    value={bulkValue}
                    onChange={setBulkValue}
                    externalDbId={externalDbId}
                    tableName={tableName}
                    boolLabels={{ true: pageTexts.boolTrue, false: pageTexts.boolFalse }}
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
        population={populationConfig}
        pagination={paginationConfig}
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
  pageSize = ITEMS_PER_PAGE,
  initialPage = 1,
  initialSearchQuery = '',
  initialIncompleteOnly = false,
  initialMissingRequiredParameter = '',
  initialParameterId = '',
  parameters,
  visibleColumns,
  paramsLoading,
  dataSourceName,
  tableDisplayName,
  requiredParameterStatus,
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
              pageSize={pageSize}
              initialPage={initialPage}
              initialSearchQuery={initialSearchQuery}
              initialIncompleteOnly={initialIncompleteOnly}
              initialMissingRequiredParameter={initialMissingRequiredParameter}
              initialParameterId={initialParameterId}
              parameters={parameters}
              visibleColumns={visibleColumns}
              paramsLoading={paramsLoading}
              requiredParameterStatus={requiredParameterStatus}
              controlsHidden={controlsHidden}
              onClose={() => onOpenChange(false)}
            />
          </DataViewerProvider>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
