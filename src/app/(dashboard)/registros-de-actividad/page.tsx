'use client';

import { useEffect, useMemo, useState } from 'react';
import { CircleMinus, CirclePlus, Columns3, Database, FilterX, FileText, ListPlus, NotepadText, Pencil, ScrollText, SlidersHorizontal, Table2 } from 'lucide-react';
import type { LogCategory, LogChange, LogChangePage, LogEntityReference, LogListItem, LogResourceContext, LogRestoreMode, LogRestorePreview, LogRestoreResult } from '@ikxvxn/databi-sharedtypes';
import { LOG_ACTION_CODES, LOG_CATEGORIES, LOG_CATEGORY_PERMISSION } from '@ikxvxn/databi-sharedtypes';
import ConfirmModal, { ConfirmModalIntent } from '@/components/appModals/ConfirmModal';
import { ColumnVisibilityModal } from '@/components/columnVisibility/ColumnVisibilityModal';
import { ActivityChangeValue } from '@/components/logActivity/ActivityChangeValue';
import { ActivityDetailCard } from '@/components/logActivity/ActivityDetailCard';
import { ActivityResourceLabel } from '@/components/logActivity/ActivityResourceLabel';
import { ActivityResultIndicator } from '@/components/logActivity/ActivityResultIndicator';
import {
  createActivityChangeOptionLabels,
  getActivityCategoryLabel,
  getResourceIcon,
  localizeAuthorizationGrantChange,
  localizeActivityChangeValue,
} from '@/components/logActivity/activityRecordPresentation';
import { SeccionTitleGroup, SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { ColumnSizingMenu } from '@/components/tableViewer/ColumnSizingMenu';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SearchInput } from '@/components/searchInput';
import { ActionButton } from '@/components/ui/action-button';
import DataViewer from '@/components/tableViewer/DataViewer';
import { DataViewerProvider } from '@/components/tableViewer/DataViewerContext';
import { ReportControls } from '@/components/reports/ReportControls';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { TableColumn } from '@/types/tableViewer';
import { useCompanyPermissions } from '@/hooks/useCompanyPermissions';
import { useAppSelector } from '@/hooks/useStore';
import { selectNormalizedDataSources } from '@/store/dataSourceSlice';
import { getLocaleTexts } from '@/i18n';
import { getParameterPresentation, getValueAliasesForSource } from '@/i18n/sourceAliases';
import { useDebouncedSearch } from '@/hooks/useDebouncedSearch';
import {
  confirmLogRestore,
  getLogChanges,
  getLogs,
  previewLogRestore,
  type ActivityLogListResponse,
} from '@/api/logService';

const PAGE_SIZE = 25;
const CHANGE_PAGE_SIZE = 25;
const MAX_CACHED_LOG_PAGES = 8;
const DEFAULT_LOG_COLUMNS = ['date', 'time', 'category', 'action', 'actor', 'entity', 'details'];

const MUTATION_CATEGORIES = new Set<LogCategory>(['parameters', 'data_sources', 'companies', 'users', 'roles']);

function getActionCategory(actionCode: string): LogCategory | undefined {
  if (actionCode.startsWith('virtual_parameter.')) return 'parameters';
  if (actionCode.startsWith('data_source.')) return 'data_sources';
  if (actionCode.startsWith('company.')) return 'companies';
  if (actionCode.startsWith('managed_user.') || actionCode.startsWith('company_membership.') || actionCode.startsWith('auth.')) return 'users';
  if (actionCode.startsWith('authorization.policy.')) return 'roles';
  if (actionCode.startsWith('report.')) return 'reports';
  if (actionCode.startsWith('report_template.') || actionCode.startsWith('report_snapshot.')) return 'reports';
  if (actionCode.startsWith('data_record.')) return 'data';
  if (actionCode.startsWith('logs.retention.')) return 'activity_records';
  return undefined;
}

function toLocalDateTimeBoundary(value: string, endOfDay = false) {
  if (!value) return undefined;
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day, endOfDay ? 23 : 0, endOfDay ? 59 : 0, endOfDay ? 59 : 0, endOfDay ? 999 : 0).toISOString();
}

function normalizeActivitySearch(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es-CR');
}

function buildActivitySearchQuery(
  value: string,
  labels: {
    categories: Record<string, string>;
    actionCodes: Record<string, string>;
    actionLabels: Record<string, string>;
    results: Record<string, string>;
    fieldLabels: Record<string, string>;
  }
) {
  const term = value.trim();
  const normalizedTerm = normalizeActivitySearch(term);
  if (!term || normalizedTerm.length < 3) return term;

  const aliases = new Set<string>();
  for (const category of LOG_CATEGORIES) {
    if (normalizeActivitySearch(labels.categories[category] ?? '').includes(normalizedTerm)) {
      aliases.add(category);
    }
  }
  for (const actionCode of LOG_ACTION_CODES) {
    const category = getActionCategory(actionCode);
    if (!category) continue;
    const operation = getActionOperation(category, actionCode);
    const label = operation ? labels.actionLabels[operation] : labels.actionCodes[actionCode];
    if (normalizeActivitySearch(label ?? '').includes(normalizedTerm)) {
      aliases.add(operation ? actionCode.split('.').at(-1) ?? actionCode : actionCode);
    }
  }
  for (const [result, label] of Object.entries(labels.results)) {
    if (normalizeActivitySearch(label).includes(normalizedTerm)) aliases.add(result);
  }
  for (const [field, label] of Object.entries(labels.fieldLabels)) {
    if (normalizeActivitySearch(label).includes(normalizedTerm)) aliases.add(field);
  }

  const query = [term, ...aliases].join(' ');
  return query.length <= 200 ? query : term;
}

function getActionOperation(category: LogCategory, actionCode: string) {
  if (category === 'reports') {
    if (actionCode.startsWith('report_template.created')) return 'create';
    if (actionCode.startsWith('report_template.updated')) return 'update';
    if (actionCode.startsWith('report_template.deleted') || actionCode.startsWith('report_snapshot.deleted')) return 'delete';
    if (actionCode.startsWith('report.export.')) return 'export';
    if (actionCode.startsWith('report_snapshot.created') || actionCode.startsWith('report_snapshot.completed')) return 'save';
    if (actionCode.startsWith('report_snapshot.downloaded')) return 'download';
  }
  if (category === 'data') {
    if (actionCode === 'data_record.read') return 'query';
    if (actionCode === 'data_record.updated') return 'update';
    if (actionCode === 'data_record.exported') return 'export';
    if (actionCode === 'data_record.imported') return 'load';
  }
  if (category === 'activity_records' && actionCode === 'logs.retention.updated') return 'update';
  if (category === 'roles' && actionCode === 'authorization.policy.updated') return 'update';
  if (category === 'data_sources' && actionCode.startsWith('data_source.sync.')) return 'update';
  if (MUTATION_CATEGORIES.has(category)) {
    if (actionCode.endsWith('.created')) return 'create';
    if (actionCode.endsWith('.updated') || actionCode.endsWith('.upserted') || actionCode.endsWith('.values_imported')) return 'update';
    if (actionCode.endsWith('.deleted')) return 'delete';
  }
  return undefined;
}

function displayValue(value: unknown, unknownLabel: string) {
  if (value === null) return '-';
  if (typeof value === 'string') return value;
  return JSON.stringify(value) ?? unknownLabel;
}

export default function LogsPage() {
  const locale = getLocaleTexts();
  const text = locale.pages.activityRecords;
  const { companyId, userId, permissions, status: permissionStatus } = useCompanyPermissions();
  const dataSources = useAppSelector(selectNormalizedDataSources);
  const dataSourcesById = useMemo(
    () => new Map(dataSources.map(source => [source.id, source])),
    [dataSources]
  );
  const allowedCategories = useMemo(
    () => LOG_CATEGORIES.filter(category => permissions.some(permission =>
      permission.resource === 'log' && permission.action === LOG_CATEGORY_PERMISSION[category]
    )),
    [permissions]
  );
  const [filters, setFilters] = useState({
    category: 'all' as LogCategory | 'all',
    fromDate: '',
    toDate: '',
  });
  const [dateRangeInvalid, setDateRangeInvalid] = useState(false);
  const {
    searchQuery: searchTerm,
    setSearchQuery: setSearchTerm,
    debouncedSearch: appliedSearchTerm,
    resetSearch,
  } = useDebouncedSearch();
  const [visibleColumnKeys, setVisibleColumnKeys] = useState(DEFAULT_LOG_COLUMNS);
  const [columnVisibilityOpen, setColumnVisibilityOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [listState, setListState] = useState<{ key: string; status: 'loading' | 'ready' | 'error' } | null>(null);
  const [listCache, setListCache] = useState<Record<string, ActivityLogListResponse>>({});
  const [lastListForScope, setLastListForScope] = useState<{ scopeKey: string; data: ActivityLogListResponse } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [changePage, setChangePage] = useState(1);
  const [changesState, setChangesState] = useState<{ key: string; status: 'loading' | 'ready' | 'error'; data?: LogChangePage } | null>(null);
  const [changesCache, setChangesCache] = useState<Record<string, LogChangePage>>({});
  const [lastChangesForDetail, setLastChangesForDetail] = useState<{ detailKey: string; data: LogChangePage } | null>(null);
  const [restorePreview, setRestorePreview] = useState<LogRestorePreview | null>(null);
  const [restoreMode, setRestoreMode] = useState<LogRestoreMode | ''>('');
  const [restoreResult, setRestoreResult] = useState<LogRestoreResult | null>(null);
  const [restoreLoading, setRestoreLoading] = useState(false);
  const [restoreError, setRestoreError] = useState(false);
  const searchQuery = buildActivitySearchQuery(appliedSearchTerm, {
    categories: text.categories as Record<string, string>,
    actionCodes: text.actionCodes as Record<string, string>,
    actionLabels: text.actionLabels as Record<string, string>,
    results: text.results as Record<string, string>,
    fieldLabels: text.fieldLabels as Record<string, string>,
  });

  const effectiveCategory = filters.category !== 'all' && allowedCategories.includes(filters.category)
    ? filters.category
    : '';
  const from = toLocalDateTimeBoundary(filters.fromDate);
  const to = toLocalDateTimeBoundary(filters.toDate, true);
  const permissionScope = permissions
    .filter(permission => permission.resource === 'log')
    .map(permission => permission.action)
    .sort()
    .join(',');
  const filterScopeKey = [effectiveCategory || 'all', filters.fromDate, filters.toDate, appliedSearchTerm.trim()].join(':');
  const listScopeKey = companyId && allowedCategories.length && !dateRangeInvalid
    ? `${userId}:${companyId}:${permissionScope}:${filterScopeKey}`
    : '';
  const listKey = listScopeKey ? `${listScopeKey}:${page}` : '';
  const cachedCurrentList = listCache[listKey];
  const currentListStatus = listState?.key === listKey
    ? listState.status
    : cachedCurrentList ? 'ready' : 'loading';
  const currentListData = cachedCurrentList ?? (
    currentListStatus === 'loading' && lastListForScope?.scopeKey === listScopeKey
      ? lastListForScope.data
      : undefined
  );
  const currentList = permissionStatus === 'ready' && listKey ? { status: currentListStatus, data: currentListData } : null;

  useEffect(() => {
    if (!companyId || permissionStatus !== 'ready' || !allowedCategories.length || dateRangeInvalid) {
      setListState(null);
      return;
    }
    const controller = new AbortController();
    const scopeKey = listScopeKey;
    const key = `${scopeKey}:${page}`;
    if (cachedCurrentList) {
      setLastListForScope({ scopeKey, data: cachedCurrentList });
      setListState({ key, status: 'ready' });
      return;
    }
    setListState({ key, status: 'loading' });
    getLogs({
      companyId,
      category: effectiveCategory || undefined,
      search: searchQuery || undefined,
      from,
      to,
      page,
      pageSize: PAGE_SIZE,
    }, controller.signal)
      .then(data => {
        if (!controller.signal.aborted) {
          setListCache(previous => {
            const next = { ...previous, [key]: data };
            const scopeKeys = Object.keys(next);
            while (scopeKeys.length > MAX_CACHED_LOG_PAGES) {
              const oldestKey = scopeKeys.shift();
              if (oldestKey) delete next[oldestKey];
            }
            return next;
          });
          setLastListForScope({ scopeKey, data });
          setListState({ key, status: 'ready' });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setListState({ key, status: 'error' });
      });
    return () => controller.abort();
  }, [allowedCategories, appliedSearchTerm, cachedCurrentList, companyId, dateRangeInvalid, effectiveCategory, from, listScopeKey, page, permissionStatus, searchQuery, to]);

  useEffect(() => {
    setSelectedId(null);
  }, [listKey]);

  const canReadDetails = permissions.some(permission =>
    permission.resource === 'log' && permission.action === 'read_detail'
  );
  const canReadTraces = permissions.some(permission =>
    permission.resource === 'log' && permission.action === 'read_traces'
  );
  const detailKey = companyId && selectedId ? `${userId}:${companyId}:${permissionScope}:${selectedId}` : '';
  const preloadedDetail = selectedId ? currentList?.data?.details?.[selectedId] : undefined;
  const currentDetail = preloadedDetail
    ? { key: detailKey, status: 'ready' as const, data: preloadedDetail }
    : null;
  useEffect(() => {
    setChangePage(1);
    setChangesState(null);
    setRestorePreview(null);
    setRestoreResult(null);
  }, [detailKey]);

  const detailActionCode = currentDetail?.data?.item.actionCode;
  const isLoadDetail = detailActionCode === 'data_record.imported' || detailActionCode === 'virtual_parameter.values_imported';
  const isBulkDetail = currentDetail?.data?.bulk === true || isLoadDetail;
  const changesPageInfo = currentDetail?.data?.changesPage;
  const hasPagedChanges = Boolean(
    isBulkDetail && changesPageInfo && changesPageInfo.total > changesPageInfo.pageSize
  );
  const changesKey = hasPagedChanges && changePage > 1 ? `${detailKey}:${changePage}` : '';
  const currentChanges = changePage === 1 && isBulkDetail && currentDetail?.data
    ? {
        status: 'ready' as const,
        data: {
          items: currentDetail.data.changeRows ?? (isLoadDetail && currentDetail.data.changes?.length ? [{
            id: 'row:0',
            entity: currentDetail.data.changes[0]?.entity,
            changes: currentDetail.data.changes,
          }] : []),
          columns: currentDetail.data.changeColumns ?? [...new Set([
            ...(currentDetail.data.changeRows ?? []).flatMap(row =>
              row.changes.map(change => change.label ?? change.field)
            ),
            ...(currentDetail.data.changes ?? []).map(change => change.label ?? change.field),
          ])],
          page: 1,
          pageSize: changesPageInfo?.pageSize ?? CHANGE_PAGE_SIZE,
          total: changesPageInfo?.total ?? (currentDetail.data.changeRows?.length ?? (currentDetail.data.changes?.length ? 1 : 0)),
        },
      }
    : changesState?.key === changesKey
      ? changesState
      : changesCache[changesKey]
        ? { status: 'ready' as const, data: changesCache[changesKey] }
        : changesState?.status === 'loading' && lastChangesForDetail?.detailKey === detailKey
          ? { status: 'loading' as const, data: lastChangesForDetail.data }
          : null;
  useEffect(() => {
    if (!companyId || !selectedId || !changesKey || !hasPagedChanges) {
      setChangesState(null);
      return;
    }
    const cachedPage = changesCache[changesKey];
    if (cachedPage) {
      setChangesState({ key: changesKey, status: 'ready', data: cachedPage });
      if (lastChangesForDetail?.detailKey !== detailKey || lastChangesForDetail.data !== cachedPage) {
        setLastChangesForDetail({ detailKey, data: cachedPage });
      }
      return;
    }
    const controller = new AbortController();
    setChangesState({
      key: changesKey,
      status: 'loading',
      ...(lastChangesForDetail?.detailKey === detailKey ? { data: lastChangesForDetail.data } : {}),
    });
    getLogChanges(companyId, selectedId, changePage, CHANGE_PAGE_SIZE, controller.signal)
      .then(data => {
        if (!controller.signal.aborted) {
          setChangesCache(previous => {
            const next = { ...previous, [changesKey]: data };
            const keys = Object.keys(next);
            while (keys.length > MAX_CACHED_LOG_PAGES) {
              const oldestKey = keys.shift();
              if (oldestKey) delete next[oldestKey];
            }
            return next;
          });
          setLastChangesForDetail({ detailKey, data });
          setChangesState({ key: changesKey, status: 'ready', data });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setChangesState(previous => ({
          key: changesKey,
          status: 'error',
          ...(previous?.key === changesKey ? { data: previous.data } : {}),
        }));
      });
    return () => controller.abort();
  }, [changePage, changesCache, changesKey, companyId, detailKey, hasPagedChanges, lastChangesForDetail, selectedId]);

  const categoriesByPermission = useMemo(() => new Set(allowedCategories), [allowedCategories]);
  const categoryLabels = text.categories;
  const entityTypes = text.entityTypes as Record<string, string>;
  const fieldLabels = text.fieldLabels as Record<string, string>;
  const actionLabels = text.actionLabels as Record<string, string>;
  const actionCodes = text.actionCodes as Record<string, string>;
  const draftCategory = filters.category !== 'all' && allowedCategories.includes(filters.category)
    ? filters.category
    : 'all';
  const formatField = (field: string, label?: string) => {
    if (label && label !== field) return fieldLabels[label] ?? label;
    return fieldLabels[field] ?? text.field;
  };
  const formatCategory = (value: LogCategory, entityType?: string, actionCode?: string) =>
    getActivityCategoryLabel(value, entityType, actionCode, categoryLabels);
  const formatAction = (category: LogCategory, value: string) => {
    const operation = getActionOperation(category, value);
    return operation ? actionLabels[operation] : actionCodes[value] ?? text.unknown;
  };
  const getContextSource = (context?: LogResourceContext) => {
    return context?.dataSource?.id && !context.dataSource.isGenericLabel
      ? dataSourcesById.get(context.dataSource.id)
      : undefined;
  };
  const getResourcePresentation = (
    category: LogCategory,
    reference?: LogEntityReference,
    context?: LogResourceContext
  ) => {
    const isParameter = ['virtual_parameter', 'virtual_parameter_value'].includes(reference?.type ?? '');
    const source = getContextSource(context);
    const authorizedName = reference?.label && !reference.isGenericLabel ? reference.label : undefined;
    const parameterName = authorizedName && isParameter && context?.table
      ? getParameterPresentation(source?.typeOfOrigin, context.table, authorizedName).name
      : authorizedName;
    const entityLabel = reference?.type
      ? entityTypes[reference.type] ??
        locale.pages.authorizationAdmin.resources[reference.type as keyof typeof locale.pages.authorizationAdmin.resources] ??
        text.unknown
      : text.unknown;
    const reportContext = reference?.type === 'report_template' ? undefined : context?.report;
    const reportLabel = reportContext?.label && !reportContext.isGenericLabel
      ? reportContext.label
      : reportContext ? entityTypes.report : undefined;
    return {
      label: category === 'data'
          ? text.dataElement
          : parameterName ?? entityLabel,
      table: context?.table && isParameter
        ? getParameterPresentation(source?.typeOfOrigin, context.table, '').table
        : context?.table,
      dataSource: context?.dataSource?.label,
      report: reportLabel,
    };
  };
  const totalItems = currentList?.data?.total ?? (lastListForScope?.scopeKey === listScopeKey ? lastListForScope.data.total : 0);
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  const changesTotalPages = Math.max(1, Math.ceil((changesPageInfo?.total ?? 0) / CHANGE_PAGE_SIZE));
  const accessDenied = permissionStatus === 'ready' && (!companyId || categoriesByPermission.size === 0);
  const hasActiveFilters = Boolean(
    filters.fromDate ||
    filters.toDate ||
    draftCategory !== 'all' ||
    searchTerm.trim() ||
    appliedSearchTerm.trim()
  );
  const boolLabels = { true: locale.pages.dataViewer.boolTrue, false: locale.pages.dataViewer.boolFalse };
  const formatActor = (actor: LogListItem['actor'] | undefined) =>
    actor?.type === 'system' ? text.system : actor?.name?.trim() || text.unknown;
  const logColumns: TableColumn[] = [
    { key: 'date', label: text.date },
    { key: 'time', label: text.time },
    { key: 'category', label: text.type },
    { key: 'action', label: text.action },
    { key: 'actor', label: text.actor },
    {
      key: 'entity',
      label: text.entity,
      render: (_value, row) => (
        <ActivityResourceLabel
          icon={getResourceIcon(
            row.categoryCode as LogCategory,
            typeof row.resourceEntityType === 'string' ? row.resourceEntityType : undefined
          )}
          tableIcon={Database}
          dataSourceIcon={Table2}
          reportIcon={NotepadText}
          label={String(row.resourceLabel ?? text.unknown)}
          showResourceIcon={false}
          tableTooltip={text.table}
          dataSourceTooltip={text.dataSource}
          reportTooltip={text.report}
        />
      ),
    },
    {
      key: 'details',
      label: text.detailsColumn,
      render: (_value, row) => (
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <ActivityResultIndicator
            result={row.resultCode as LogListItem['result']}
            label={String(row.resultLabel ?? text.unknown)}
            tooltipLabel={text.result}
          />
          <ActivityResourceLabel
            contextOnly
            icon={ScrollText}
            tableIcon={Table2}
            dataSourceIcon={Database}
            reportIcon={NotepadText}
            table={typeof row.resourceTable === 'string' ? row.resourceTable : undefined}
            dataSource={typeof row.resourceDataSource === 'string' ? row.resourceDataSource : undefined}
            report={typeof row.resourceReport === 'string' ? row.resourceReport : undefined}
            tableTooltip={text.table}
            dataSourceTooltip={text.dataSource}
            reportTooltip={text.report}
          />
        </div>
      ),
    },
  ];
  const logRows = (currentList?.data?.items ?? []).map(item => {
    const resource = getResourcePresentation(item.category, item.entity, item.context);
    return {
      id: item.id,
      date: new Date(item.occurredAt).toLocaleDateString('es-CR'),
      time: new Date(item.occurredAt).toLocaleTimeString('es-CR'),
      category: formatCategory(item.category, item.entity?.type, item.actionCode),
      categoryCode: item.category,
      action: formatAction(item.category, item.actionCode),
      actor: formatActor(item.actor),
      resourceLabel: resource.label,
      resourceEntityType: item.entity?.type,
      resourceTable: resource.table,
      resourceDataSource: resource.dataSource,
      resourceReport: resource.report,
      result: text.results[item.result],
      resultCode: item.result,
      resultLabel: text.results[item.result],
      hasDetails: item.hasDetails === true,
      hasTraces: item.hasTraces === true,
    };
  });
  const visibleLogRows = logRows;
  const detailContext = currentDetail?.data?.context;
  const parameterSource = getContextSource(detailContext);
  const parameterSourceKey = parameterSource?.typeOfOrigin;
  const changeOptionLabels = createActivityChangeOptionLabels(locale);
  const detailValueAliases = detailContext?.table
    ? getValueAliasesForSource(parameterSourceKey, detailContext.table)
    : undefined;
  const localizeChangeValue = (
    change: LogChange,
    value: unknown,
    entityReference = change.entity
  ) => localizeActivityChangeValue(value, entityReference?.type, change.field, changeOptionLabels, {
      sourceValueAliases: entityReference?.isGenericLabel ? undefined : detailValueAliases?.[change.field],
      booleanLabels: boolLabels,
    });
  const parameterTableLabel = detailContext?.table
    ? getParameterPresentation(parameterSourceKey, detailContext.table, '').table
    : undefined;
  const detailResource = currentDetail?.data?.item;
  const detailResourcePresentation = detailResource
    ? getResourcePresentation(detailResource.category, detailResource.entity, detailContext)
    : undefined;
  const DetailResourceIcon = detailResource
    ? getResourceIcon(detailResource.category, detailResource.entity?.type)
    : undefined;
  const bulkRows = (currentChanges?.data?.items ?? currentDetail?.data?.changeRows ?? []).map(row => {
    const values: Record<string, unknown> = {
      id: row.id,
      resourceLabel: row.entity?.isGenericLabel ? text.dataElement : row.entity?.label ?? text.dataElement,
    };
    for (const change of row.changes) {
      const key = change.label ?? change.field;
      const hasBefore = Object.hasOwn(change, 'before') && change.before !== undefined;
      const hasAfter = Object.hasOwn(change, 'after') && change.after !== undefined;
      values[`change:${key}`] = {
        hasBefore,
        hasAfter,
        outcome: change.outcome,
        before: hasBefore ? displayValue(localizeChangeValue(change, change.before, change.entity ?? row.entity), text.unknown) : '',
        after: hasAfter ? displayValue(localizeChangeValue(change, change.after, change.entity ?? row.entity), text.unknown) : '',
      };
    }
    return values;
  });
  const bulkColumnKeys = currentChanges?.data?.columns ?? currentDetail?.data?.changeColumns ?? [];
  const bulkColumns: TableColumn[] = [
    {
      key: 'resource',
      label: text.entity,
      render: (_value, row) => (
        <ActivityResourceLabel
          icon={getResourceIcon(
            row.resourceCategory as LogCategory,
            typeof row.resourceEntityType === 'string' ? row.resourceEntityType : undefined
          )}
          tableIcon={Table2}
          dataSourceIcon={Database}
          reportIcon={NotepadText}
          label={String(row.resourceLabel ?? text.dataElement)}
          showResourceIcon={false}
          table={!isLoadDetail && detailContext?.table ? parameterTableLabel : undefined}
          dataSource={!isLoadDetail ? detailContext?.dataSource?.label : undefined}
          report={!isLoadDetail ? detailContext?.report?.label : undefined}
          tableTooltip={text.table}
          dataSourceTooltip={text.dataSource}
          reportTooltip={text.report}
        />
      ),
    },
    ...bulkColumnKeys.map(key => {
      const localizedAlias = detailContext?.table
        ? getParameterPresentation(parameterSourceKey, detailContext.table, key).name
        : key;
      return {
        key: `change:${key}`,
        label: localizedAlias !== key ? localizedAlias : fieldLabels[key] ?? key,
        render: (value: unknown) => {
          if (!value || typeof value !== 'object') return '';
          const pair = value as { hasBefore: boolean; hasAfter: boolean; before: string; after: string; outcome?: LogChange['outcome'] };
          return (
            <ActivityChangeValue
              before={pair.before}
              after={pair.after}
              hasBefore={pair.hasBefore}
              hasAfter={pair.hasAfter}
              outcome={pair.outcome}
              beforeLabel={text.before}
              afterLabel={text.after}
              beforeTooltip={text.beforeTooltip}
              afterTooltip={text.afterTooltip}
              resultLabel={text.result}
              notAppliedLabel={text.notApplied}
              compact
            />
          );
        },
      };
    }),
  ];
  const affectedRoles = [...new Set((currentDetail?.data?.changes ?? []).flatMap(change => {
    const grant = localizeAuthorizationGrantChange(detailResource?.actionCode, change, locale);
    return grant ? [grant.role] : [];
  }))];
  const detailContextSummary = (
    <ActivityResourceLabel
      contextOnly
      icon={SlidersHorizontal}
      tableIcon={Table2}
      dataSourceIcon={Database}
      reportIcon={FileText}
      table={parameterTableLabel}
      dataSource={detailContext?.dataSource?.label}
      report={detailResource?.entity?.type !== 'report_template' ? detailContext?.report?.label : undefined}
      actor={formatActor(detailResource?.actor ?? currentList?.data?.items.find(item => item.id === selectedId)?.actor)}
      actorTooltip={text.actor}
      role={affectedRoles.join(', ')}
      roleTooltip={locale.pages.authorizationAdmin.role}
      tableTooltip={text.table}
      dataSourceTooltip={text.dataSource}
      reportTooltip={text.report}
      showContextValues
    />
  );
  const localizeParameterName = (change: LogChange) => {
    const rawName = change.entity?.type === 'virtual_parameter_value'
      ? change.label ?? change.entity.label
      : change.entity?.label ?? change.label;
    if (!['virtual_parameter', 'virtual_parameter_value'].includes(change.entity?.type ?? '') || !rawName || change.entity?.isGenericLabel || !detailContext?.table) {
      return undefined;
    }
    const localizedName = getParameterPresentation(parameterSourceKey, detailContext.table, rawName).name;
    return localizedName;
  };
  const grantGroups = new Map<string, {
    resource: string;
    added: { id: string; role: string; action: string }[];
    removed: { id: string; role: string; action: string }[];
  }>();
  const changeRows = (currentDetail?.data?.changes ?? []).flatMap((change: LogChange) => {
    const hasBefore = Object.hasOwn(change, 'before') && change.before !== undefined;
    const hasAfter = Object.hasOwn(change, 'after') && change.after !== undefined;
    if (!hasBefore && !hasAfter && change.outcome !== 'rejected') return [];
    const detailItem = currentDetail?.data?.item;
    const resourceCategory = detailItem?.category ?? 'data';
    const resourceEntity = change.entity ?? detailItem?.entity;
    const isReportTemplate = resourceEntity?.type === 'report_template';
    const resourceContext = isReportTemplate ? undefined : detailContext;
    const isParameterChange = change.entity?.type === 'virtual_parameter' || change.entity?.type === 'virtual_parameter_value';
    const parameterName = localizeParameterName(change);
    const resource = getResourcePresentation(resourceCategory, resourceEntity, resourceContext);
    const grantChange = localizeAuthorizationGrantChange(detailItem?.actionCode, change, locale);
    if (grantChange) {
      let group = grantGroups.get(grantChange.resourceKey);
      if (!group) {
        group = { resource: grantChange.resource, added: [], removed: [] };
        grantGroups.set(grantChange.resourceKey, group);
      }
      if (grantChange.before) group.removed.push({ id: change.id, role: grantChange.role, action: grantChange.before });
      if (grantChange.after) group.added.push({ id: change.id, role: grantChange.role, action: grantChange.after });
      return [];
    }
    return [{
      id: change.id,
      entityType: resourceEntity?.type,
      resourceCategory,
      resourceEntityType: resourceEntity?.type,
      parameterName,
      resource: resource.label,
      resourceLabel: isParameterChange ? parameterName ?? resource.label : resource.label,
      resourceTable: resource.table,
      resourceDataSource: resource.dataSource,
      resourceReport: resource.report,
      field: formatField(change.field, isParameterChange && change.entity?.type === 'virtual_parameter_value' ? undefined : change.label),
      isParameterChange,
      outcome: change.outcome,
      hasBefore,
      hasAfter,
      before: hasBefore ? displayValue(localizeChangeValue(change, change.before), text.unknown) : undefined,
      after: hasAfter ? displayValue(localizeChangeValue(change, change.after), text.unknown) : undefined,
    }];
  });
  const parameterChangeCount = changeRows.filter(change => change.isParameterChange).length;
  const detailDate = detailResource ? new Date(detailResource.occurredAt) : undefined;
  const affectedFieldsCount = currentDetail?.data?.summary?.changeCount ?? detailResource?.changeCount ?? 0;
  const isPaginatedDetail = isBulkDetail;
  const startRestorePreview = async () => {
    if (!companyId || !selectedId) return;
    setRestoreLoading(true);
    setRestoreError(false);
    setRestoreResult(null);
    try {
      const preview = await previewLogRestore(companyId, selectedId);
      setRestorePreview(preview);
      setRestoreMode(preview.modeOptions.length === 1 ? preview.modeOptions[0] : '');
    } catch {
      setRestoreError(true);
    } finally {
      setRestoreLoading(false);
    }
  };

  const confirmRestore = async () => {
    if (!companyId || !selectedId || !restorePreview || !restoreMode) return false;
    setRestoreLoading(true);
    setRestoreError(false);
    try {
      const result = await confirmLogRestore(companyId, selectedId, restorePreview.previewId, restoreMode);
      setRestoreResult(result);
      setListCache({});
      setRestorePreview(null);
      setRestoreMode('');
      return true;
    } catch {
      setRestoreError(true);
      return false;
    } finally {
      setRestoreLoading(false);
    }
  };

  const handleClearFilters = () => {
    const clearedFilters: typeof filters = { category: 'all', fromDate: '', toDate: '' };
    setFilters(clearedFilters);
    resetSearch();
    setDateRangeInvalid(false);
    setPage(1);
  };

  return (
    <DataViewerProvider>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 p-4">
        <SeccionTitleGroup
          title={text.title}
          description={text.description}
          Icon={ScrollText}
          action={(
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <ActionButton
                  type="button"
                  responsive
                  variant="primary"
                  icon={<ListPlus />}
                  aria-label={locale.common.moreActions}
                >
                  {locale.common.moreActions}
                </ActionButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>{locale.common.viewerMenu}</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => setColumnVisibilityOpen(true)}>
                  <Columns3 className="size-4 stroke-[1.5]" />
                  {locale.common.columnVisibility.title}
                </DropdownMenuItem>
                <ColumnSizingMenu labels={locale.common} showLabel={false} showActionColumnControl />
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        />
        <Card className="relative flex min-h-0 w-full min-w-0 max-w-full flex-1 flex-col gap-4 overflow-hidden p-4">
          <ReportControls
            id="activity-filter-controls"
            showText={locale.pages.clientReports.showControls}
            hideText={locale.pages.clientReports.hideControls}
          >
            <search className="min-w-0 shrink-0" aria-label={text.selectFilters}>
              <SubseccionTitleGroup title={text.selectFilters} ordinal={1} />
              <fieldset className="min-w-0 space-y-3">
                <legend className="sr-only">{text.selectFilters}</legend>
                  <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
                    <div className="min-w-0 space-y-1">
                      <label htmlFor="activity-search" className="text-sm font-medium">{text.searchLabel}</label>
                      <SearchInput
                        id="activity-search"
                        name="search"
                        type="search"
                        maxLength={200}
                        placeholder={text.searchPlaceholder}
                        ariaLabel={text.searchLabel}
                        clearAriaLabel={locale.common.ariaLabels.clearSearch}
                        value={searchTerm}
                        onChange={value => {
                          setSearchTerm(value);
                          setPage(1);
                        }}
                        disabled={permissionStatus !== 'ready' || accessDenied}
                        className="min-w-0 w-full"
                      />
                    </div>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <ActionButton type="button" variant="outline" color="danger" icon={<FilterX />} onClick={handleClearFilters} disabled={!hasActiveFilters} aria-label={text.clearFilters} />
                      </TooltipTrigger>
                      <TooltipContent side="top">{text.clearFilters}</TooltipContent>
                    </Tooltip>
                  </div>
                  <div
                    className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <label htmlFor="activity-from-date" className="text-sm font-medium">{text.fromDate}</label>
                      <Input
                        id="activity-from-date"
                        name="from"
                        type="date"
                        value={filters.fromDate}
                        max={filters.toDate || undefined}
                        aria-invalid={dateRangeInvalid}
                        onChange={event => {
                          const nextFromDate = event.target.value;
                          setFilters(current => ({ ...current, fromDate: nextFromDate }));
                          setDateRangeInvalid(Boolean(nextFromDate && filters.toDate && nextFromDate > filters.toDate));
                          setPage(1);
                        }}
                        disabled={permissionStatus !== 'ready' || accessDenied}
                      />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <label htmlFor="activity-to-date" className="text-sm font-medium">{text.toDate}</label>
                      <Input
                        id="activity-to-date"
                        name="to"
                        type="date"
                        value={filters.toDate}
                        min={filters.fromDate || undefined}
                        aria-invalid={dateRangeInvalid}
                        onChange={event => {
                          const nextToDate = event.target.value;
                          setFilters(current => ({ ...current, toDate: nextToDate }));
                          setDateRangeInvalid(Boolean(filters.fromDate && nextToDate && filters.fromDate > nextToDate));
                          setPage(1);
                        }}
                        disabled={permissionStatus !== 'ready' || accessDenied}
                      />
                    </div>
                    <div className="min-w-0 space-y-1 sm:col-span-2 2xl:col-span-1">
                      <label htmlFor="activity-category" className="text-sm font-medium">{text.category}</label>
                      <Select
                        name="category"
                        value={draftCategory}
                        disabled={permissionStatus !== 'ready' || accessDenied}
                        onValueChange={value => {
                          setFilters(current => ({ ...current, category: value as LogCategory | 'all' }));
                          setPage(1);
                        }}
                      >
                        <SelectTrigger id="activity-category" className="w-full" aria-label={text.category}>
                          <SelectValue placeholder={text.allCategories} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">{text.allCategories}</SelectItem>
                          {LOG_CATEGORIES.filter(item => allowedCategories.includes(item)).map(item => (
                            <SelectItem key={item} value={item}>{formatCategory(item)}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  {dateRangeInvalid ? <p role="alert" aria-live="polite" className="text-sm text-destructive">{text.invalidDateRange}</p> : null}
              </fieldset>
            </search>
          </ReportControls>
          <DataViewer
            columns={logColumns.filter(column => visibleColumnKeys.includes(column.key))}
            data={visibleLogRows}
            pageSize={PAGE_SIZE}
            totalItems={totalItems}
            loading={permissionStatus === 'loading' || currentList?.status === 'loading'}
            errorText={permissionStatus === 'error' || currentList?.status === 'error'
              ? text.loadError
              : accessDenied ? text.accessDenied : undefined}
            emptyText={text.empty}
            loadingText={text.loading}
            boolLabels={boolLabels}
            layoutKey="activity-logs"
            rowDetailTooltip={text.details}
            isRowDetailAvailable={row => (canReadDetails && row.hasDetails === true) || (canReadTraces && row.hasTraces === true)}
            onRowDetail={row => setSelectedId(String(row.id))}
            pagination={{
              currentPage: page,
              totalPages,
              onPageChange: setPage,
              ariaLabel: locale.common.ariaLabels.pagination,
              previousText: locale.common.previous,
              nextText: locale.common.next,
              goToPageText: locale.common.ariaLabels.goToPage,
            }}
          />
        </Card>

        <ColumnVisibilityModal
          open={columnVisibilityOpen}
          onOpenChange={setColumnVisibilityOpen}
          options={logColumns.map(column => ({ value: column.key, label: column.label }))}
          selectedValues={visibleColumnKeys}
          onApply={setVisibleColumnKeys}
          labels={locale.common.columnVisibility}
        />

        <Dialog open={Boolean(selectedId)} onOpenChange={open => { if (!open) setSelectedId(null); }}>
          <DialogContent className="general-modal-container flex h-[90vh] max-h-[90vh] w-[95vw] max-w-4xl flex-col overflow-hidden sm:w-full">
            <DialogHeader className="shrink-0 [&_h2]:break-words">
              <DialogTitle className="sr-only">{text.detailTitle}</DialogTitle>
              <SeccionTitleGroup
                title={text.detailTitle}
                Icon={DetailResourceIcon ?? ScrollText}
                description={selectedId ? (
                  <DialogDescription asChild>
                    <span>{detailContextSummary}</span>
                  </DialogDescription>
                ) : undefined}
              />
            </DialogHeader>
            <div className="min-h-0 flex flex-1 flex-col overflow-hidden pt-2 text-sm">
              {selectedId && !currentDetail ? <p role="alert" className="text-sm text-destructive">{text.detailLoadError}</p> : null}
              {currentDetail?.data ? (
                <ActivityDetailCard
                  icon={DetailResourceIcon ?? ScrollText}
                  title={detailResourcePresentation?.label ?? text.unknown}
                  date={detailDate?.toLocaleDateString('es-CR') ?? text.unknown}
                  time={detailDate?.toLocaleTimeString('es-CR') ?? text.unknown}
                  dateAriaLabel={`${text.date}: ${detailDate?.toLocaleDateString('es-CR') ?? text.unknown}`}
                  timeAriaLabel={`${text.time}: ${detailDate?.toLocaleTimeString('es-CR') ?? text.unknown}`}
                  dateTooltip={text.date}
                  timeTooltip={text.time}
                  changeCount={affectedFieldsCount}
                  changeCountTooltip={text.numberOfChanges}
                  resultLabel={`${text.result}: ${text.results[detailResource?.result ?? 'failure']}`}
                  isSuccessful={detailResource?.result === 'success'}
                  fillContent
                >
                  <div className={`flex min-h-0 flex-1 flex-col gap-4 ${isPaginatedDetail ? '' : 'overflow-y-auto overscroll-contain'}`}>
                    {currentDetail.data.detailStatus === 'purged' ? <p className="text-sm text-muted-foreground">{text.detailPurged}</p> : null}
                    {currentDetail.data.detailStatus === 'not_applicable' ? <p className="text-sm text-muted-foreground">{text.noDetail}</p> : null}
                    {currentDetail.data.capabilities.readTraces && currentDetail.data.traces?.length ? (
                      <section className="space-y-2">
                        <h4 className="text-sm font-semibold">{text.traces}</h4>
                        <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted/40 p-3 text-xs">{currentDetail.data.traces.join('\n')}</pre>
                      </section>
                    ) : null}
                    {isBulkDetail ? (
                      <div className="flex min-h-0 min-w-0 flex-1">
                        <DataViewerProvider defaultFitted={false}>
                          <DataViewer
                            columns={bulkColumns}
                            data={bulkRows}
                            pageSize={CHANGE_PAGE_SIZE}
                            totalItems={changesPageInfo?.total ?? bulkRows.length}
                            loading={currentChanges?.status === 'loading'}
                            errorText={currentChanges?.status === 'error' ? text.detailLoadError : undefined}
                            emptyText={text.noChanges}
                            loadingText={text.loading}
                            boolLabels={boolLabels}
                            layoutKey={`log-changes-${selectedId ?? ''}`}
                            pagination={{
                              currentPage: changePage,
                              totalPages: changesTotalPages,
                              onPageChange: setChangePage,
                              ariaLabel: locale.common.ariaLabels.pagination,
                              previousText: locale.common.previous,
                              nextText: locale.common.next,
                              goToPageText: locale.common.ariaLabels.goToPage,
                            }}
                          />
                        </DataViewerProvider>
                      </div>
                    ) : (!isBulkDetail || currentChanges?.status === 'ready') && currentChanges?.status !== 'error' ? (
                      changeRows.length || grantGroups.size ? (
                        <div className="divide-y">
                          {[...grantGroups.entries()].map(([key, group]) => (
                            <section key={key} className="min-w-0 space-y-3 py-4 first:pt-0">
                              <h4 className="flex min-w-0 items-center gap-2 font-medium">
                                <Pencil className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                                <span className="min-w-0 break-words">{group.resource}</span>
                              </h4>
                              <ul className="space-y-3 pl-6 text-sm leading-6">
                                {([
                                  { key: 'added', label: text.permissionGranted, icon: CirclePlus, color: 'text-[var(--color-ok)]', items: group.added },
                                  { key: 'removed', label: text.permissionRevoked, icon: CircleMinus, color: 'text-[var(--color-error)]', items: group.removed },
                                ]).flatMap(({ key: kind, label, icon: Icon, color, items }) =>
                                  items.map(item => (
                                      <li key={`${kind}:${item.id}`} className="flex min-w-0 items-start gap-2.5">
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <span role="img" aria-label={label} className={`mt-1 inline-flex shrink-0 ${color}`}>
                                              <Icon className="size-4" aria-hidden="true" />
                                            </span>
                                          </TooltipTrigger>
                                          <TooltipContent side="top">{label}</TooltipContent>
                                        </Tooltip>
                                        <span className="min-w-0 break-words" title={affectedRoles.length > 1 ? item.role : undefined}>{item.action}</span>
                                      </li>
                                  ))
                                )}
                              </ul>
                            </section>
                          ))}
                          {changeRows.map(change => {
                            const fieldLabel = change.entityType === 'virtual_parameter_value'
                              ? change.parameterName ?? text.field
                              : change.isParameterChange && change.parameterName && parameterChangeCount > 1
                                ? `${change.parameterName} · ${change.field}`
                                : change.field;
                            return (
                              <div key={change.id} className="min-w-0 space-y-2 py-3 first:pt-0">
                                <p className="flex min-w-0 items-center gap-2 truncate font-medium" title={fieldLabel}>
                                  <Pencil className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                                  <span className="min-w-0 truncate">{fieldLabel}</span>
                                </p>
                                <ActivityChangeValue
                                  before={change.before}
                                  after={change.after}
                                  hasBefore={change.hasBefore}
                                  hasAfter={change.hasAfter}
                                  outcome={change.outcome}
                                  beforeLabel={text.before}
                                  afterLabel={text.after}
                                  beforeTooltip={text.beforeTooltip}
                                  afterTooltip={text.afterTooltip}
                                  showLabelsAsTooltips={false}
                                  resultLabel={text.result}
                                  notAppliedLabel={text.notApplied}
                                />
                              </div>
                            );
                          })}
                        </div>
                      ) : <p className="text-sm text-muted-foreground">{text.noChanges}</p>
                    ) : null}
                    {currentDetail.data.item.category === 'data' && currentDetail.data.capabilities.restore ? (
                      <button type="button" className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground disabled:opacity-50" disabled={restoreLoading} onClick={() => void startRestorePreview()}>
                        {restoreLoading ? text.restorePreviewLoading : text.restoreAction}
                      </button>
                    ) : null}
                    {restoreError ? <p role="alert" className="text-sm text-destructive">{text.restoreError}</p> : null}
                    {restoreResult ? <p role="status" className="text-sm text-muted-foreground">{text.restoreComplete.replace('{count}', String(restoreResult.appliedCount))}</p> : null}
                  </div>
                </ActivityDetailCard>
              ) : null}
            </div>
          </DialogContent>
        </Dialog>

        <ConfirmModal
          open={Boolean(restorePreview)}
          onOpenChange={open => { if (!open) { setRestorePreview(null); setRestoreMode(''); } }}
          intent={ConfirmModalIntent.Action}
          title={text.restorePreviewTitle}
          description={text.restorePreviewDescription}
          confirmText={text.restoreConfirm}
          confirmDisabled={!restoreMode || restoreLoading || !restorePreview?.modeOptions.length}
          onConfirm={confirmRestore}
        >
          {restorePreview ? (
            <div className="space-y-3">
              <p>{text.restoreCounts.replace('{eligible}', String(restorePreview.eligibleCount)).replace('{conflicts}', String(restorePreview.conflictCount))}</p>
              {restorePreview.modeOptions.length ? (
                <div className="space-y-1">
                  <label className="text-sm font-medium">{text.restoreMode}</label>
                  <Select value={restoreMode} onValueChange={value => setRestoreMode(value as LogRestoreMode)}>
                    <SelectTrigger aria-label={text.restoreMode}>
                      <SelectValue placeholder={text.restoreChooseMode} />
                    </SelectTrigger>
                    <SelectContent>
                      {restorePreview.modeOptions.map(mode => <SelectItem key={mode} value={mode}>{text.restoreModes[mode]}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              ) : <p className="text-sm text-muted-foreground">{text.restoreUnavailable}</p>}
            </div>
          ) : null}
        </ConfirmModal>
      </div>
    </DataViewerProvider>
  );
}
