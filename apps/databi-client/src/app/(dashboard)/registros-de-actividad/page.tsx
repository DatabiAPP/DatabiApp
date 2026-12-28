'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Columns3, Database, FilterX, ListPlus, NotepadText, ScrollText, Table2 } from 'lucide-react';
import type { LogCategory, LogListItem, LogResourceContext } from '@ikxvxn/databi-sharedtypes';
import { LOG_CATEGORIES, LOG_CATEGORY_PERMISSION } from '@ikxvxn/databi-sharedtypes';
import { getLogs } from '@/api/logService';
import { ColumnVisibilityModal } from '@/components/columnVisibility/ColumnVisibilityModal';
import { ActivityLogDetail } from '@/components/logActivity/ActivityLogDetail';
import { ActivityResourceLabel } from '@/components/logActivity/ActivityResourceLabel';
import { ActivityResultIndicator } from '@/components/logActivity/ActivityResultIndicator';
import {
  buildActivitySearchQuery, formatActivityAction, formatActivityActor, getActivityCategoryLabel,
  getActivityResource,
} from '@/components/logActivity/activityRecordPresentation';
import { useScopedQuery } from '@/hooks/useScopedQuery';
import { ReportControls } from '@/components/reports/ReportControls';
import { SearchInput } from '@/components/searchInput';
import { SeccionTitleGroup, SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { ColumnSizingMenu } from '@/components/tableViewer/ColumnSizingMenu';
import DataViewer from '@/components/tableViewer/DataViewer';
import { DataViewerProvider } from '@/components/tableViewer/DataViewerContext';
import { ActionButton } from '@/components/ui/action-button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { DatePicker } from '@/components/ui/date-picker';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useCompanyPermissions } from '@/hooks/useCompanyPermissions';
import { useDebouncedSearch } from '@/hooks/useDebouncedSearch';
import { useAppSelector } from '@/hooks/useStore';
import { getLocaleTexts } from '@/i18n';
import { selectNormalizedDataSources } from '@/store/dataSourceSlice';
import type { TableColumn } from '@/types/tableViewer';

const PAGE_SIZE = 25;
const DEFAULT_LOG_COLUMNS = ['date', 'time', 'category', 'action', 'actor', 'entity', 'details'];
const EMPTY_FILTERS = { category: 'all' as LogCategory | 'all', fromDate: '', toDate: '' };
const LOG_DATE_FORMATTER = new Intl.DateTimeFormat('es-CR');
const LOG_TIME_FORMATTER = new Intl.DateTimeFormat('es-CR', {
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
});

function toLocalDateTimeBoundary(value: string, endOfDay = false) {
  if (!value) return undefined;
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day, endOfDay ? 23 : 0, endOfDay ? 59 : 0, endOfDay ? 59 : 0, endOfDay ? 999 : 0).toISOString();
}

export default function LogsPage() {
  const locale = getLocaleTexts();
  const text = locale.pages.activityRecords;
  const { companyId, userId, permissions, status: permissionStatus } = useCompanyPermissions();
  const dataSources = useAppSelector(selectNormalizedDataSources);
  const dataSourcesById = useMemo(() => new Map(dataSources.map(source => [source.id, source])), [dataSources]);
  const allowedCategories = useMemo(() => LOG_CATEGORIES.filter(category =>
    permissions.some(permission => permission.resource === 'log' && permission.action === LOG_CATEGORY_PERMISSION[category])
  ), [permissions]);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [visibleColumns, setVisibleColumns] = useState(DEFAULT_LOG_COLUMNS);
  const [columnVisibilityOpen, setColumnVisibilityOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [selection, setSelection] = useState<{ listKey: string; id: string } | null>(null);
  const { searchQuery: search, setSearchQuery: setSearch, debouncedSearch, resetSearch } = useDebouncedSearch();
  const category = filters.category !== 'all' && allowedCategories.includes(filters.category) ? filters.category : 'all';
  const invalidDateRange = Boolean(filters.fromDate && filters.toDate && filters.fromDate > filters.toDate);
  const permissionScope = permissions.filter(permission => permission.resource === 'log').map(permission => permission.action).sort().join(',');
  const scope = companyId && allowedCategories.length && !invalidDateRange && permissionStatus === 'ready'
    ? JSON.stringify([userId, companyId, permissionScope, category, filters.fromDate, filters.toDate, debouncedSearch.trim()]) : '';
  const listKey = scope ? `${scope}:${page}` : '';
  useEffect(() => {
    setSelection(current => (current && current.listKey !== listKey ? null : current));
  }, [listKey]);
  const query = buildActivitySearchQuery(debouncedSearch, text);
  const from = toLocalDateTimeBoundary(filters.fromDate);
  const to = toLocalDateTimeBoundary(filters.toDate, true);
  const load = useCallback(async (signal: AbortSignal) => {
    if (!companyId) throw new Error('Activity query requires a company');
    return getLogs({
      companyId,
      category: category === 'all' ? undefined : category,
      search: query || undefined,
      from,
      to,
      page,
      pageSize: PAGE_SIZE,
    }, signal);
  }, [companyId, category, query, from, to, page]);
  const list = useScopedQuery({ key: listKey, scope, load });
  const canRead = useCallback(
    (action: string) => permissions.some(permission => permission.resource === 'log' && permission.action === action),
    [permissions]
  );
  const canReadDetails = canRead('read_detail');
  const canReadAdvancedActivity = canRead('read_advanced_activity');
  const canReadTraces = canRead('read_traces');
  const accessDenied = permissionStatus === 'ready' && (!companyId || !allowedCategories.length);
  const boolTrueLabel = locale.pages.dataViewer.boolTrue;
  const boolFalseLabel = locale.pages.dataViewer.boolFalse;
  const boolLabels = useMemo(
    () => ({ true: boolTrueLabel, false: boolFalseLabel }),
    [boolTrueLabel, boolFalseLabel]
  );
  const getSourceKey = useCallback(
    (context?: LogResourceContext) => context?.dataSource?.id && !context.dataSource.isGenericLabel
      ? dataSourcesById.get(context.dataSource.id)?.typeOfOrigin : undefined,
    [dataSourcesById]
  );
  const formatCategory = useCallback(
    (value: LogCategory, entityType?: string, actionCode?: string) =>
      getActivityCategoryLabel(value, entityType, actionCode, text.categories),
    [text.categories]
  );
  const total = list.data?.total ?? 0;
  const selectedItem = selection?.listKey === listKey ? list.data?.items.find(item => item.id === selection.id) : undefined;
  const selectedDetail = selectedItem ? list.data?.details?.[selectedItem.id] : undefined;
  const detailContext = selectedDetail?.context ?? selectedItem?.context;
  const columns: TableColumn[] = useMemo(() => [
    { key: 'date', label: text.date },
    { key: 'time', label: text.time },
    { key: 'category', label: text.type },
    { key: 'action', label: text.action },
    { key: 'actor', label: text.actor },
    {
      key: 'entity', label: text.entity,
      render: (_value, row) => <span className="block min-w-0 truncate">{String(row.resourceLabel ?? text.unknown)}</span>,
    },
    {
      key: 'details', label: text.detailsColumn,
      render: (_value, row) => (
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <ActivityResultIndicator result={row.resultCode as LogListItem['result']} label={String(row.resultLabel ?? text.unknown)} tooltipLabel={text.result} />
          <ActivityResourceLabel
            contextOnly icon={ScrollText} tableIcon={Table2} dataSourceIcon={Database} reportIcon={NotepadText}
            table={typeof row.resourceTable === 'string' ? row.resourceTable : undefined}
            dataSource={typeof row.resourceDataSource === 'string' ? row.resourceDataSource : undefined}
            report={typeof row.resourceReport === 'string' ? row.resourceReport : undefined}
            tableTooltip={text.table} dataSourceTooltip={text.dataSource} reportTooltip={text.report}
          />
        </div>
      ),
    },
  ], [text]);
  const visibleTableColumns = useMemo(
    () => columns.filter(column => visibleColumns.includes(column.key)),
    [columns, visibleColumns]
  );
  const columnOptions = useMemo(
    () => columns.map(column => ({ value: column.key, label: column.label })),
    [columns]
  );
  const rows = useMemo(
    () => (list.data?.items ?? []).map(item => {
      const resource = getActivityResource(item.category, item.entity, item.context, getSourceKey(item.context), locale);
      const occurredDate = new Date(item.occurredAt);
      return {
        id: item.id, date: LOG_DATE_FORMATTER.format(occurredDate), time: LOG_TIME_FORMATTER.format(occurredDate),
        category: formatCategory(item.category, item.entity?.type, item.actionCode), categoryCode: item.category,
        action: formatActivityAction(item.category, item.actionCode, text), actor: formatActivityActor(item.actor, text),
        resourceLabel: resource.label, resourceTable: resource.table,
        resourceDataSource: resource.dataSource, resourceReport: resource.report,
        result: text.results[item.result], resultCode: item.result, resultLabel: text.results[item.result],
        hasDetails: item.hasDetails === true, hasTraces: item.hasTraces === true,
      };
    }),
    [formatCategory, getSourceKey, list.data?.items, locale, text]
  );
  const isRowDetailAvailable = useCallback(
    (row: Record<string, unknown>) =>
      ((row.categoryCode === 'advanced_activity' ? canReadAdvancedActivity : canReadDetails) && row.hasDetails === true) ||
      (canReadTraces && row.hasTraces === true),
    [canReadAdvancedActivity, canReadDetails, canReadTraces]
  );
  const handleRowDetail = useCallback(
    (row: Record<string, unknown>) => setSelection({ listKey, id: String(row.id) }),
    [listKey]
  );
  const handlePageChange = useCallback((nextPage: number) => setPage(nextPage), []);
  const paginationConfig = useMemo(() => ({
    currentPage: page,
    totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    onPageChange: handlePageChange,
    ariaLabel: locale.common.ariaLabels.pagination,
    previousText: locale.common.previous,
    nextText: locale.common.next,
    goToPageText: locale.common.ariaLabels.goToPage,
  }), [handlePageChange, locale.common.ariaLabels.goToPage, locale.common.ariaLabels.pagination, locale.common.next, locale.common.previous, page, total]);
  const updateFilters = (next: Partial<typeof filters>) => {
    setFilters(current => ({ ...current, ...next }));
    setPage(1);
  };
  const clearFilters = () => { setFilters(EMPTY_FILTERS); resetSearch(); setPage(1); };
  const hasFilters = Boolean(filters.fromDate || filters.toDate || category !== 'all' || search.trim() || debouncedSearch.trim());
  const filtersDisabled = permissionStatus !== 'ready' || accessDenied;

  return (
    <DataViewerProvider>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 p-4">
        <SeccionTitleGroup
          title={text.title} description={text.description} Icon={ScrollText}
          action={(
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <ActionButton type="button" responsive variant="primary" icon={<ListPlus />} aria-label={locale.common.moreActions}>{locale.common.moreActions}</ActionButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>{locale.common.viewerMenu}</DropdownMenuLabel>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger className="gap-2">
                    <Columns3 className="size-4 stroke-[1.5]" />
                    {locale.pages.clientReports.viewerColumnsRows}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuItem onSelect={() => setColumnVisibilityOpen(true)}>
                      <Columns3 className="size-4 stroke-[1.5]" />{locale.common.columnVisibility.title}
                    </DropdownMenuItem>
                    <ColumnSizingMenu labels={locale.common} showLabel={false} showActionColumnControl />
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        />
        <Card className="relative flex min-h-0 w-full min-w-0 max-w-full flex-1 flex-col gap-4 overflow-hidden p-4">
          <ReportControls id="activity-filter-controls" showText={locale.pages.clientReports.showControls} hideText={locale.pages.clientReports.hideControls}>
            <search className="flex min-w-0 shrink-0 flex-col" aria-label={text.selectFilters}>
              <SubseccionTitleGroup title={text.selectFilters} ordinal={1} />
              <fieldset className="min-w-0 space-y-3">
                <legend className="sr-only">{text.selectFilters}</legend>
                <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <Label htmlFor="activity-search">{text.searchLabel}</Label>
                    <SearchInput
                      id="activity-search" name="search" type="search" maxLength={200} placeholder={text.searchPlaceholder}
                      ariaLabel={text.searchLabel} clearAriaLabel={locale.common.ariaLabels.clearSearch} value={search}
                      onChange={value => { setSearch(value); setPage(1); }} disabled={filtersDisabled} className="min-w-0 w-full"
                    />
                  </div>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <ActionButton type="button" variant="outline" color="danger" icon={<FilterX />} onClick={clearFilters} disabled={!hasFilters} aria-label={text.clearFilters} />
                    </TooltipTrigger>
                    <TooltipContent side="top">{text.clearFilters}</TooltipContent>
                  </Tooltip>
                </div>
                <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3">
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <Label htmlFor="activity-from-date">{text.fromDate}</Label>
                    <DatePicker
                      id="activity-from-date"
                      value={filters.fromDate}
                      max={filters.toDate || undefined}
                      ariaInvalid={invalidDateRange}
                      disabled={filtersDisabled}
                      clearable
                      clearAriaLabel={locale.common.ariaLabels.clearSearch}
                      onChange={fromDate => updateFilters({ fromDate })}
                    />
                  </div>
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <Label htmlFor="activity-to-date">{text.toDate}</Label>
                    <DatePicker
                      id="activity-to-date"
                      value={filters.toDate}
                      min={filters.fromDate || undefined}
                      ariaInvalid={invalidDateRange}
                      disabled={filtersDisabled}
                      clearable
                      clearAriaLabel={locale.common.ariaLabels.clearSearch}
                      onChange={toDate => updateFilters({ toDate })}
                    />
                  </div>
                  <div className="flex min-w-0 flex-col gap-1.5 sm:col-span-2 2xl:col-span-1">
                    <Label htmlFor="activity-category">{text.category}</Label>
                    <Select name="category" value={category} disabled={filtersDisabled} onValueChange={value => updateFilters({ category: value as LogCategory | 'all' })}>
                      <SelectTrigger id="activity-category" className="w-full" aria-label={text.category}><SelectValue placeholder={text.allCategories} /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">{text.allCategories}</SelectItem>
                        {allowedCategories.map(value => <SelectItem key={value} value={value}>{formatCategory(value)}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                {invalidDateRange ? <p role="alert" aria-live="polite" className="text-sm text-destructive">{text.invalidDateRange}</p> : null}
              </fieldset>
            </search>
          </ReportControls>
          <DataViewer
            columns={visibleTableColumns} data={rows} pageSize={PAGE_SIZE} totalItems={total}
            loading={permissionStatus === 'loading' || list.status === 'loading'}
            errorText={permissionStatus === 'error' || list.status === 'error' ? text.loadError : accessDenied ? text.accessDenied : undefined}
            emptyText={text.empty} loadingText={text.loading} boolLabels={boolLabels} layoutKey="activity-logs" rowDetailTooltip={text.details}
            isRowDetailAvailable={isRowDetailAvailable}
            onRowDetail={handleRowDetail}
            pagination={paginationConfig}
          />
        </Card>
        <ColumnVisibilityModal
          open={columnVisibilityOpen} onOpenChange={setColumnVisibilityOpen} options={columnOptions}
          selectedValues={visibleColumns} onApply={setVisibleColumns} labels={locale.common.columnVisibility}
        />
        {companyId && selectedItem ? (
          <ActivityLogDetail
            key={`${listKey}:${selectedItem.id}`} companyId={companyId} item={selectedDetail?.item ?? selectedItem}
            detail={selectedDetail} sourceKey={getSourceKey(detailContext)} canReadAdvancedActivity={canReadAdvancedActivity}
            onClose={() => setSelection(null)}
          />
        ) : null}
      </div>
    </DataViewerProvider>
  );
}
