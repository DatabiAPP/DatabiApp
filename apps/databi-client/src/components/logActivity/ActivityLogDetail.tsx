'use client';

import { useCallback, useRef, useState } from 'react';
import { CircleMinus, CirclePlus, Database, Eye, FileText, Info, Pencil, ScrollText, SlidersHorizontal, Table2 } from 'lucide-react';
import type { LogChange, LogChangePage, LogDetailResponse, LogListItem, LogRestoreMode, LogRestorePreview, LogRestoreResult } from '@ikxvxn/databi-sharedtypes';
import { confirmLogRestore, getLogChanges, getViewedRow, previewLogRestore } from '@/api/logService';
import { ConfigurationSummaryGrid } from '@/components/appModals/ConfigurationSummaryGrid';
import ConfirmModal, { ConfirmModalIntent } from '@/components/appModals/ConfirmModal';
import DetailField from '@/components/appModals/DetailField';
import {
  HANDLED_REPORT_SUMMARY_FILTER_KEYS,
  buildReportConfigurationSummary,
  formatDynamicReportColumnKey,
} from '@/components/reports/reportCatalogUtils';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import DataViewer from '@/components/tableViewer/DataViewer';
import { DataViewerProvider } from '@/components/tableViewer/DataViewerContext';
import { TableState } from '@/components/tableState';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { getLocaleTexts } from '@/i18n';
import { getFieldAliasForSource, getParameterPresentation, getValueAliasesForSource } from '@/i18n/sourceAliases';
import { localizeLogicalExpression } from '@/lib/utils';
import type { TableColumn } from '@/types/tableViewer';
import { ActivityChangeValue } from './ActivityChangeValue';
import { ActivityDetailCard } from './ActivityDetailCard';
import { ActivityResourceLabel } from './ActivityResourceLabel';
import {
  buildActivityFieldLabels, createActivityChangeOptionLabels, displayActivityValue, formatActivityActor,
  getActivityResource, getResourceIcon, getViewedFields, localizeActivityChangeValue,
  localizeAuthorizationGrantChange, resolveActivityFieldLabel,
} from './activityRecordPresentation';
import { useScopedQuery } from '@/hooks/useScopedQuery';

const PAGE_SIZE = 25;

interface ActivityLogDetailProps {
  companyId: string;
  item: LogListItem;
  detail?: LogDetailResponse;
  sourceKey?: string | number;
  canReadAdvancedActivity: boolean;
  onClose: () => void;
  onRestored: () => void;
}

export function ActivityLogDetail({
  companyId, item, detail, sourceKey, canReadAdvancedActivity, onClose, onRestored,
}: ActivityLogDetailProps) {
  const locale = getLocaleTexts();
  const text = locale.pages.activityRecords;
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [page, setPage] = useState(1);
  const [preview, setPreview] = useState<LogRestorePreview | null>(null);
  const [mode, setMode] = useState<LogRestoreMode | ''>('');
  const [restoreResult, setRestoreResult] = useState<LogRestoreResult | null>(null);
  const [restoreLoading, setRestoreLoading] = useState(false);
  const [restoreError, setRestoreError] = useState(false);
  const isViewedRow = item.category === 'advanced_activity' &&
    item.actionCode === 'data_record.detail_viewed' && canReadAdvancedActivity;
  const data = detail ?? (isViewedRow ? {
    item, context: item.context, detailStatus: 'not_applicable' as const,
    capabilities: { readChanges: false, readTraces: false, restore: false },
  } : undefined);
  const context = data?.context;
  const isViewedActivity = item.category === 'advanced_activity';
  const isLoad = item.actionCode === 'data_record.imported' || item.actionCode === 'virtual_parameter.values_imported';
  const isBulk = data?.bulk === true || isLoad;
  const loadRow = useCallback((signal: AbortSignal) => getViewedRow(companyId, item.id, signal), [companyId, item.id]);
  const viewedRow = useScopedQuery({
    key: isViewedRow ? item.id : '', scope: item.id, load: loadRow,
  });
  const loadChanges = useCallback((signal: AbortSignal) =>
    getLogChanges(companyId, item.id, page, PAGE_SIZE, signal), [companyId, item.id, page]);
  const pagedChanges = useScopedQuery({
    key: isBulk && page > 1 && (data?.changesPage?.total ?? 0) > (data?.changesPage?.pageSize ?? PAGE_SIZE) ? String(page) : '',
    scope: item.id, load: loadChanges,
  });
  const firstChanges: LogChangePage = {
    items: data?.changeRows ?? (isLoad && data?.changes?.length ? [{
      id: 'row:0', entity: data.changes[0]?.entity, changes: data.changes,
    }] : []),
    columns: data?.changeColumns ?? [...new Set([
      ...(data?.changeRows ?? []).flatMap(row => row.changes.map(change => change.label ?? change.field)),
      ...(data?.changes ?? []).map(change => change.label ?? change.field),
    ])],
    page: 1, pageSize: data?.changesPage?.pageSize ?? PAGE_SIZE,
    total: data?.changesPage?.total ?? (data?.changeRows?.length ?? (data?.changes?.length ? 1 : 0)),
  };
  const changes = page === 1 ? firstChanges : pagedChanges.data;
  const boolLabels = { true: locale.pages.dataViewer.boolTrue, false: locale.pages.dataViewer.boolFalse };
  const fieldLabels: Record<string, string> = buildActivityFieldLabels(locale, sourceKey, context?.table);
  const optionLabels = createActivityChangeOptionLabels(locale, fieldLabels);
  const valueAliases = context?.table ? getValueAliasesForSource(sourceKey, context.table) : undefined;
  const formatField = (field: string, label?: string) =>
    label && label !== field ? fieldLabels[label] ?? label : fieldLabels[field] ?? text.field;
  const localize = (change: LogChange, value: unknown, entity = change.entity) => {
    if (typeof value === 'string' && context?.table && !entity?.isGenericLabel) {
      if (change.field === 'expression' && entity?.type === 'virtual_parameter') {
        return localizeLogicalExpression(value, sourceKey, context.table);
      }
      if (change.field === 'name' && entity?.type === 'virtual_parameter') {
        return getParameterPresentation(sourceKey, context.table, value).name;
      }
    }
    return localizeActivityChangeValue(value, entity?.type, change.field, optionLabels, {
      sourceValueAliases: entity?.isGenericLabel ? undefined : valueAliases?.[change.field], booleanLabels: boolLabels,
    });
  };
  const toTagItems = (value: unknown): string[] | undefined => {
    if (!Array.isArray(value) || value.length === 0) return undefined;
    if (!value.every(entry => entry === null || typeof entry !== 'object')) return undefined;
    const items = value
      .map(entry => displayActivityValue(entry, text.unknown))
      .filter(entry => entry !== '-');
    return items.length > 0 ? items : undefined;
  };
  const formatPair = (change: LogChange, entity = change.entity) => {
    const localizedBefore = localize(change, change.before, entity);
    const localizedAfter = localize(change, change.after, entity);
    return {
      hasBefore: Object.hasOwn(change, 'before') && change.before !== undefined,
      hasAfter: Object.hasOwn(change, 'after') && change.after !== undefined,
      before: displayActivityValue(localizedBefore, text.unknown),
      after: displayActivityValue(localizedAfter, text.unknown),
      beforeItems: toTagItems(localizedBefore),
      afterItems: toTagItems(localizedAfter),
      outcome: change.outcome,
    };
  };
  const comparisonLabels = {
    beforeLabel: text.before, afterLabel: text.after, beforeTooltip: text.beforeTooltip,
    afterTooltip: text.afterTooltip, resultLabel: text.result, notAppliedLabel: text.notApplied,
  };
  const tableLabel = context?.table ? getParameterPresentation(sourceKey, context.table, '').table : undefined;
  const bulkRows = (changes?.items ?? []).map(row => ({
    id: row.id,
    resourceLabel: row.entity?.isGenericLabel ? text.dataElement : row.entity?.label ?? text.dataElement,
    ...Object.fromEntries(row.changes.map(change => [
      `change:${change.label ?? change.field}`, formatPair(change, change.entity ?? row.entity),
    ])),
  }));
  const bulkColumns: TableColumn[] = [
    {
      key: 'resource', label: text.entity,
      render: (_value, row) => (
        <span className="block min-w-0 truncate">{String(row.resourceLabel ?? text.dataElement)}</span>
      ),
    },
    ...(changes?.columns ?? firstChanges.columns ?? []).map(key => {
      const alias = context?.table ? getParameterPresentation(sourceKey, context.table, key).name : key;
      return {
        key: `change:${key}`, label: alias !== key ? alias : fieldLabels[key] ?? key,
        render: (value: unknown) => value && typeof value === 'object'
          ? <ActivityChangeValue {...value as ReturnType<typeof formatPair>} {...comparisonLabels} compact /> : '',
      };
    }),
  ];
  const grants = new Map<string, {
    resource: string;
    added: { id: string; role: string; action: string }[];
    removed: { id: string; role: string; action: string }[];
  }>();
  const roles = new Set<string>();
  const changeRows = (data?.changes ?? []).flatMap(change => {
    const pair = formatPair(change);
    if (!pair.hasBefore && !pair.hasAfter && change.outcome !== 'rejected') return [];
    const grant = localizeAuthorizationGrantChange(item.actionCode, change, locale);
    if (grant) {
      if (item.actionCode === 'authorization.policy.updated') roles.add(grant.role);
      const group = grants.get(grant.resourceKey) ?? { resource: grant.resource, added: [], removed: [] };
      if (grant.before) group.removed.push({ id: change.id, role: grant.role, action: grant.before });
      if (grant.after) group.added.push({ id: change.id, role: grant.role, action: grant.after });
      grants.set(grant.resourceKey, group);
      return [];
    }
    const isParameter = change.entity?.type === 'virtual_parameter' || change.entity?.type === 'virtual_parameter_value';
    const name = change.entity?.type === 'virtual_parameter_value'
      ? change.label ?? change.entity.label : change.entity?.label ?? change.label;
    const parameterName = isParameter && name && !change.entity?.isGenericLabel && context?.table
      ? getParameterPresentation(sourceKey, context.table, name).name : undefined;
    return [{
      ...pair, id: change.id, entityType: (change.entity ?? item.entity)?.type, isParameter, parameterName,
      field: formatField(change.field, isParameter && change.entity?.type === 'virtual_parameter_value' ? undefined : change.label),
    }];
  });
  const distinctParameterCount = new Set(
    changeRows
      .filter(change => change.isParameter && change.parameterName)
      .map(change => change.parameterName)
  ).size;
  const resource = getActivityResource(item.category, item.entity, context, sourceKey, locale);
  const Icon = data ? getResourceIcon(item.category, item.entity?.type) : ScrollText;
  const date = data ? new Date(item.occurredAt) : undefined;
  const dateLabel = date?.toLocaleDateString('es-CR') ?? text.unknown;
  const timeLabel = date?.toLocaleTimeString('es-CR') ?? text.unknown;
  const count = isViewedRow && viewedRow.status === 'ready'
    ? viewedRow.data?.fields.length ?? 0 : data?.summary?.changeCount ?? item.changeCount ?? 0;
  const resolveReportFieldLabel = (key: string) =>
    formatDynamicReportColumnKey(
      key,
      (base) => resolveActivityFieldLabel(fieldLabels, base),
      locale.pages.clientReports,
      Object.keys(fieldLabels)
    );

  const localizeReportValue = (entry: unknown, field: string) => {
    const isColumnKeyField =
      field === 'visibleColumns' ||
      field === 'hiddenColumnKeys' ||
      field === 'sortBy' ||
      field === 'pivotBy' ||
      field === 'key';
    if (isColumnKeyField) {
      if (Array.isArray(entry)) {
        return entry.map((item) => (typeof item === 'string' ? resolveReportFieldLabel(item) : item));
      }
      if (typeof entry === 'string') {
        return resolveReportFieldLabel(entry);
      }
    }
    return localizeActivityChangeValue(entry, 'report', field, optionLabels, { booleanLabels: boolLabels });
  };

  const renderViewedChange = (change: LogChange) => {
    if (change.field === 'filters' && change.after && typeof change.after === 'object' && !Array.isArray(change.after)) {
      const rawFilters = change.after as Record<string, unknown>;
      const structuredFields = buildReportConfigurationSummary(
        rawFilters,
        [],
        locale.pages.clientReports,
        resolveReportFieldLabel,
        undefined,
        { omitDefaultRowVisibility: true, omitHiddenColumns: true }
      );
      const hasDroppedFilterBy =
        Array.isArray(rawFilters.filterBy) &&
        rawFilters.filterBy.length > 0 &&
        !structuredFields.some((field) => field.label === locale.pages.clientReports.savedAdvancedFilters);
      const extraFilters = Object.fromEntries(
        Object.entries(rawFilters).filter(
          ([key]) =>
            !HANDLED_REPORT_SUMMARY_FILTER_KEYS.has(key) ||
            (key === 'filterBy' && hasDroppedFilterBy)
        )
      );
      const extraFields = Object.keys(extraFilters).length
        ? getViewedFields(extraFilters, '', fieldLabels, localizeReportValue, 'filters', true)
        : [];
      return <ConfigurationSummaryGrid fields={[...structuredFields, ...extraFields]} />;
    }
    const cleanValue =
      change.field === 'visibleColumns' && Array.isArray(change.after)
        ? change.after.filter((col) => typeof col !== 'string' || !col.startsWith('__reportGroupColumn'))
        : change.after;
    return (
      <ConfigurationSummaryGrid
        fields={getViewedFields(cleanValue, '', fieldLabels, localizeReportValue, change.field, change.field === 'filters')}
      />
    );
  };
  const localizeRowValue = (value: unknown, field: string) => {
    const matches = Object.keys(valueAliases ?? {}).filter(key => context?.table &&
      (field === key || field === getFieldAliasForSource(sourceKey, context.table, key)));
    return localizeActivityChangeValue(value, 'data_record', field, optionLabels, {
      sourceValueAliases: matches.length === 1 ? valueAliases?.[matches[0]] : undefined, booleanLabels: boolLabels,
    });
  };
  const closePreview = () => { setPreview(null); setMode(''); };
  const startRestore = async () => {
    setRestoreLoading(true);
    setRestoreError(false);
    setRestoreResult(null);
    try {
      const result = await previewLogRestore(companyId, item.id);
      setPreview(result);
      setMode(result.modeOptions.length === 1 ? result.modeOptions[0] : '');
    } catch { setRestoreError(true); }
    finally { setRestoreLoading(false); }
  };
  const confirmRestore = async () => {
    if (!preview || !mode) return false;
    setRestoreLoading(true);
    setRestoreError(false);
    try {
      setRestoreResult(await confirmLogRestore(companyId, item.id, preview.previewId, mode));
      closePreview();
      onRestored();
      return true;
    } catch { setRestoreError(true); return false; }
    finally { setRestoreLoading(false); }
  };

  return (
    <>
      <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
        <DialogContent
          className="general-modal-container flex h-[90vh] max-h-[90vh] w-[95vw] flex-col overflow-hidden sm:w-full sm:max-w-4xl"
          onOpenAutoFocus={event => {
            if (isViewedRow && titleRef.current) { event.preventDefault(); titleRef.current.focus(); }
          }}
        >
          <DialogHeader className="shrink-0 [&_h2]:break-words">
            <DialogTitle ref={titleRef} tabIndex={-1} className="sr-only">{text.detailTitle}</DialogTitle>
            <SeccionTitleGroup title={text.detailTitle} Icon={Icon} description={(
              <DialogDescription asChild>
                <span>
                  <ActivityResourceLabel
                    contextOnly icon={SlidersHorizontal} tableIcon={Table2} dataSourceIcon={Database} reportIcon={FileText}
                    table={tableLabel} dataSource={context?.dataSource?.label}
                    report={item.entity?.type !== 'report_template' ? context?.report?.label : undefined}
                    actor={formatActivityActor(item.actor, text)} actorTooltip={text.actor}
                    role={[...roles].join(', ')} roleTooltip={locale.pages.authorizationAdmin.role}
                    tableTooltip={text.table} dataSourceTooltip={text.dataSource} reportTooltip={text.report} showContextValues
                  />
                </span>
              </DialogDescription>
            )} />
          </DialogHeader>
          <div className="min-h-0 flex flex-1 flex-col overflow-hidden pt-2 text-sm">
            {!data ? <p role="alert" className="text-sm text-destructive">{text.detailLoadError}</p> : (
              <ActivityDetailCard
                icon={Icon} title={resource.label} date={dateLabel} time={timeLabel}
                dateAriaLabel={`${text.date}: ${dateLabel}`} timeAriaLabel={`${text.time}: ${timeLabel}`}
                dateTooltip={text.date} timeTooltip={text.time} changeCount={count}
                changeCountTooltip={isViewedActivity ? text.numberOfViewedFields : text.numberOfChanges}
                resultLabel={`${text.result}: ${text.results[item.result]}`} isSuccessful={item.result === 'success'} fillContent
                headerAction={isViewedRow ? (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button type="button" aria-label={text.viewedRowCurrentValues} className="rounded-sm p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <Info className="size-4" aria-hidden="true" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="top" align="end" sideOffset={4} className="max-w-72">{text.viewedRowCurrentValues}</TooltipContent>
                  </Tooltip>
                ) : undefined}
              >
                <div className={`flex min-h-0 flex-1 flex-col gap-4 ${isBulk ? '' : 'overflow-y-auto overscroll-contain'}`}>
                  {data.detailStatus === 'purged' ? <p className="text-sm text-muted-foreground">{text.detailPurged}</p> : null}
                  {data.detailStatus === 'not_applicable' && !isViewedRow ? <p className="text-sm text-muted-foreground">{text.noDetail}</p> : null}
                  {isViewedRow ? (
                    <section className="flex min-h-0 flex-1 flex-col">
                      {viewedRow.status === 'loading' ? (
                        <div role="status" className="flex min-h-0 flex-1">
                          <TableState className="min-h-0 flex-1" icon={<Spinner className="size-8 text-muted-foreground" />} text={text.viewedRowLoading} />
                        </div>
                      ) : viewedRow.status === 'error' ? <p role="alert" className="text-destructive">{text.viewedRowUnavailable}</p> :
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          {viewedRow.data?.fields.flatMap(field => getViewedFields(field.value, field.label, fieldLabels, localizeRowValue, field.label)).map((field, index) =>
                            <DetailField key={`${field.label}:${index}`} label={field.label} value={field.value} />)}
                        </div>}
                    </section>
                  ) : null}
                  {data.capabilities.readTraces && data.traces?.length ? (
                    <section className="space-y-2">
                      <h4 className="text-sm font-semibold">{text.traces}</h4>
                      <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted/40 p-3 text-xs">{data.traces.join('\n')}</pre>
                    </section>
                  ) : null}
                  {isBulk ? (
                    <div className="flex min-h-0 min-w-0 flex-1">
                      <DataViewerProvider defaultFitted>
                        <DataViewer
                          columns={bulkColumns} data={bulkRows} pageSize={PAGE_SIZE}
                          totalItems={data.changesPage?.total ?? bulkRows.length} loading={pagedChanges.status === 'loading'}
                          errorText={pagedChanges.status === 'error' ? text.detailLoadError : undefined}
                          emptyText={text.noChanges} loadingText={text.loading} boolLabels={boolLabels} layoutKey={`log-changes-${item.id}`}
                          pagination={{
                            currentPage: page, totalPages: Math.max(1, Math.ceil((data.changesPage?.total ?? 0) / PAGE_SIZE)),
                            onPageChange: setPage, ariaLabel: locale.common.ariaLabels.pagination, previousText: locale.common.previous,
                            nextText: locale.common.next, goToPageText: locale.common.ariaLabels.goToPage,
                          }}
                        />
                      </DataViewerProvider>
                    </div>
                  ) : !isViewedRow ? (
                    changeRows.length || grants.size ? (
                      <div className="divide-y">
                        {[...grants.entries()].map(([key, group]) => (
                          <section key={key} className="min-w-0 space-y-3 py-4 first:pt-0">
                            <h4 className="flex min-w-0 items-center gap-2 font-medium">
                              <Pencil className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                              <span className="min-w-0 break-words">{group.resource}</span>
                            </h4>
                            <ul className="space-y-3 pl-6 text-sm leading-6">
                              {[
                                { key: 'added', label: text.permissionGranted, icon: CirclePlus, color: 'text-[var(--color-ok)]', items: group.added },
                                { key: 'removed', label: text.permissionRevoked, icon: CircleMinus, color: 'text-[var(--color-error)]', items: group.removed },
                              ].flatMap(({ key: kind, label, icon: GrantIcon, color, items }) => items.map(grant => (
                                <li key={`${kind}:${grant.id}`} className="flex min-w-0 items-start gap-2.5">
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <span role="img" aria-label={label} className={`mt-1 inline-flex shrink-0 ${color}`}><GrantIcon className="size-4" aria-hidden="true" /></span>
                                    </TooltipTrigger>
                                    <TooltipContent side="top">{label}</TooltipContent>
                                  </Tooltip>
                                  <span className="min-w-0 break-words" title={roles.size > 1 ? grant.role : undefined}>{grant.action}</span>
                                </li>
                              )))}
                            </ul>
                          </section>
                        ))}
                        {isViewedActivity ? (data.changes ?? []).map(change => Object.hasOwn(change, 'after') ? (
                          <section key={change.id} className="min-w-0 space-y-3 py-3 first:pt-0">
                            <h4 className="flex min-w-0 items-center gap-2 font-medium">
                              <Eye className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                              <span className="min-w-0 break-words">{formatField(change.field, change.label)}</span>
                            </h4>
                            {renderViewedChange(change)}
                          </section>
                        ) : null) : changeRows.map(change => {
                          const label = change.entityType === 'virtual_parameter_value' ? change.parameterName ?? text.field :
                            change.isParameter && change.parameterName && distinctParameterCount > 1 ? `${change.parameterName} · ${change.field}` : change.field;
                          return (
                            <div key={change.id} className="min-w-0 space-y-2 py-3 first:pt-0">
                              <p className="flex min-w-0 items-center gap-2 truncate font-medium" title={label}>
                                <Pencil className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" /><span className="min-w-0 truncate">{label}</span>
                              </p>
                              <ActivityChangeValue {...change} {...comparisonLabels} showLabelsAsTooltips={false} />
                            </div>
                          );
                        })}
                      </div>
                    ) : <p className="text-sm text-muted-foreground">{text.noChanges}</p>
                  ) : null}
                  {item.category === 'data' && data.capabilities.restore ? (
                    <button type="button" className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground disabled:opacity-50" disabled={restoreLoading} onClick={() => void startRestore()}>
                      {restoreLoading ? text.restorePreviewLoading : text.restoreAction}
                    </button>
                  ) : null}
                  {restoreError ? <p role="alert" className="text-sm text-destructive">{text.restoreError}</p> : null}
                  {restoreResult ? <p role="status" className="text-sm text-muted-foreground">{text.restoreComplete.replace('{count}', String(restoreResult.appliedCount))}</p> : null}
                </div>
              </ActivityDetailCard>
            )}
          </div>
        </DialogContent>
      </Dialog>
      <ConfirmModal
        open={Boolean(preview)} onOpenChange={open => { if (!open) closePreview(); }} intent={ConfirmModalIntent.Action}
        title={text.restorePreviewTitle} description={text.restorePreviewDescription} confirmText={text.restoreConfirm}
        confirmDisabled={!mode || restoreLoading || !preview?.modeOptions.length} onConfirm={confirmRestore}
      >
        {preview ? (
          <div className="space-y-3">
            <p>{text.restoreCounts.replace('{eligible}', String(preview.eligibleCount)).replace('{conflicts}', String(preview.conflictCount))}</p>
            {preview.modeOptions.length ? (
              <div className="space-y-1">
                <label className="text-sm font-medium">{text.restoreMode}</label>
                <Select value={mode} onValueChange={value => setMode(value as LogRestoreMode)}>
                  <SelectTrigger aria-label={text.restoreMode}><SelectValue placeholder={text.restoreChooseMode} /></SelectTrigger>
                  <SelectContent>{preview.modeOptions.map(value => <SelectItem key={value} value={value}>{text.restoreModes[value]}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            ) : <p className="text-sm text-muted-foreground">{text.restoreUnavailable}</p>}
          </div>
        ) : null}
      </ConfirmModal>
    </>
  );
}
