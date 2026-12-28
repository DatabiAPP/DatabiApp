'use client';

import StepWrapper from '../StepWrapper';
import { SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { getLocaleTexts } from '@/i18n';
import { getTableAliasForSource, type SourceAliasTarget } from '@/i18n/sourceAliases';
import { formatDateDDMMYYYY } from '@/utils/dateFormatting';
import { getSyncErrorText } from '@/utils/syncErrorPresentation';
import {
  CheckCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  PlugZap,
  RefreshCw,
  Settings,
  XCircle,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { SyncRunDetail, SyncTableRowsPage } from '@ikxvxn/databi-sharedtypes';
import { LogEventType } from '@/types/dataSourceModal';
import type { DataSourceActivityItem, LogEntry } from '@/types/dataSourceModal';

interface Props {
  isActive?: boolean;
  sourceKey: SourceAliasTarget;
  items: DataSourceActivityItem[];
  page: number;
  totalPages: number;
  loading: boolean;
  historyError: boolean;
  previousLabel: string;
  nextLabel: string;
  emptyLabel: string;
  selectLabel: string;
  loadingLabel: string;
  detailsRunId: string | null;
  targetSyncRunId?: string;
  polledRun: SyncRunDetail | null;
  detailsOpen: boolean;
  detailsLoading: boolean;
  selectedRun: SyncRunDetail | null;
  tableRowsOpen: boolean;
  tableRowsLoading: boolean;
  tableRowsError: boolean;
  selectedTableName: string | null;
  selectedTableRows: SyncTableRowsPage | null;
  pollingError: boolean;
  statusLabels: Record<string, string>;
  stateLabels: Record<string, string>;
  triggerLabels: Record<string, string>;
  rowsLabel: string;
  errorLabel: string;
  retryLabel: string;
  retryingLabel: string;
  retryAllLabel: string;
  retryAllProgressLabel: string;
  retryingAll: boolean;
  retryingTable: string | null;
  canRetry?: boolean;
  onPageChange: (page: number) => void;
  onOpenDetails: (runId: string) => void;
  onDetailsOpenChange: (open: boolean) => void;
  onOpenTableRows: (runId: string, tableName: string) => void;
  onTableRowsOpenChange: (open: boolean) => void;
  onTableRowsPageChange: (page: number) => void;
  onRetry: (tableName: string) => void;
  onRetryAll: () => void;
}

const EVENT_CONFIG: Record<LogEventType, { icon: LucideIcon; bgColor: string; iconColor: string }> =
  {
    [LogEventType.ConnectionCreated]: {
      icon: PlugZap,
      bgColor: 'bg-[var(--color-ok)]',
      iconColor: 'text-white',
    },
    [LogEventType.SyncStarted]: {
      icon: RefreshCw,
      bgColor: 'bg-[var(--color-info)]',
      iconColor: 'text-white',
    },
    [LogEventType.SyncCompleted]: {
      icon: CheckCircle,
      bgColor: 'bg-[var(--color-ok)]',
      iconColor: 'text-white',
    },
    [LogEventType.SyncFailed]: {
      icon: XCircle,
      bgColor: 'bg-[var(--color-error)]',
      iconColor: 'text-white',
    },
    [LogEventType.ConfigUpdated]: {
      icon: Settings,
      bgColor: 'bg-[var(--color-warning)]',
      iconColor: 'text-white',
    },
  };

function formatTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${formatDateDDMMYYYY(date)} ${date.toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })}`;
}

function formatSyncPhase(
  phase: string,
  sourceKey: SourceAliasTarget,
  stateLabels: Record<string, string>
): string {
  const routeProgress = /^loading:([^:]+):(\d+)$/.exec(phase);
  if (!routeProgress) return stateLabels[phase] ?? phase;
  const routeLabel = getTableAliasForSource(sourceKey, routeProgress[1]);
  return `${stateLabels.loading ?? 'Cargando'} · ${routeLabel} · página ${routeProgress[2]}`;
}

function isActiveRun(status: string) {
  return status === 'pending' || status === 'syncing';
}

function formatSyncRowValue(value: unknown): string {
  if (value === null || value === undefined) return '-';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (Array.isArray(value)) return value.map(formatSyncRowValue).join(', ');
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

const rowClassName = 'min-h-10 w-full min-w-0 rounded border bg-card px-2 py-1.5 text-left';

const StepLog = ({
  isActive = true,
  sourceKey,
  items,
  page,
  totalPages,
  loading,
  historyError,
  previousLabel,
  nextLabel,
  emptyLabel,
  selectLabel,
  loadingLabel,
  detailsRunId,
  targetSyncRunId,
  polledRun,
  detailsOpen,
  detailsLoading,
  selectedRun,
  tableRowsOpen,
  tableRowsLoading,
  tableRowsError,
  selectedTableName,
  selectedTableRows,
  pollingError,
  statusLabels,
  stateLabels,
  triggerLabels,
  rowsLabel,
  errorLabel,
  retryLabel,
  retryingLabel,
  retryAllLabel,
  retryAllProgressLabel,
  retryingAll,
  retryingTable,
  canRetry = true,
  onPageChange,
  onOpenDetails,
  onDetailsOpenChange,
  onOpenTableRows,
  onTableRowsOpenChange,
  onTableRowsPageChange,
  onRetry,
  onRetryAll,
}: Props) => {
  const modal = getLocaleTexts().pages.dataSources.modal;
  const logEvents = modal.logEvents as Record<string, string>;
  const logFields = modal.logFields as Record<string, string>;

  const renderRowContent = (
    eventType: LogEventType,
    label: string,
    timestamp: string,
    details: string,
    opensDetails = false,
    spinning = false
  ) => {
    const config = EVENT_CONFIG[eventType] ?? EVENT_CONFIG[LogEventType.ConfigUpdated];
    const Icon = config.icon;
    return (
      <span className="grid w-full min-w-0 grid-cols-[24px_minmax(0,1fr)_auto] items-center gap-2">
        <span
          className={`flex size-6 items-center justify-center rounded-full ${config.bgColor}`}
          aria-hidden="true"
        >
          {spinning ? (
            <Spinner className="size-3 text-white" />
          ) : (
            <Icon className={`size-3 ${config.iconColor}`} />
          )}
        </span>
        <span className="min-w-0 whitespace-normal break-words text-xs leading-tight">
          <span className="block font-medium">{label}</span>
          {details && <span className="block text-muted-foreground">{details}</span>}
        </span>
        <span className="flex items-center justify-end gap-1 whitespace-nowrap text-xs text-muted-foreground">
          <time dateTime={timestamp}>{formatTimestamp(timestamp)}</time>
          {opensDetails ? (
            <ChevronRight className="size-3 shrink-0" aria-hidden="true" />
          ) : (
            <span className="size-3 shrink-0" aria-hidden="true" />
          )}
        </span>
      </span>
    );
  };

  const renderEvent = (entry: LogEntry) => {
    const changedFields = entry.changedFields?.map(field => logFields[field] ?? modal.logLabels.unknownField).join(', ');
    const details = changedFields ? `${modal.logLabels.details}: ${changedFields}` : entry.details;
    return (
      <div key={entry.id} className={rowClassName}>
        {renderRowContent(
          entry.eventType,
          logEvents[entry.eventType] ?? modal.logLabels.event,
          entry.timestamp,
          [details, entry.executedBy].filter(Boolean).join(' · ')
        )}
      </div>
    );
  };

  const renderSync = (item: Extract<DataSourceActivityItem, { kind: 'sync' }>) => {
    const live = polledRun?.id === item.syncRunId ? polledRun : null;
    const run = live ?? item;
    const active = isActiveRun(run.status);
    const eventType = active
      ? LogEventType.SyncStarted
      : run.status === 'completed'
        ? LogEventType.SyncCompleted
        : LogEventType.SyncFailed;
    const label = active
      ? modal.logEvents.syncInProgress
      : run.status === 'partially_completed'
        ? statusLabels[run.status]
        : logEvents[eventType];
    const timestamp =
      live?.completedAt ??
      item.events.find((event) => event.eventType === eventType)?.timestamp ??
      item.timestamp;
    const details = `${run.totalProcessedRows.toLocaleString('es-MX')} ${rowsLabel}`;
    const opening = detailsLoading && detailsRunId === item.syncRunId;
    return (
      <Button
        key={item.id}
        type="button"
        variant="ghost"
        className={`${rowClassName} h-auto ${targetSyncRunId === item.syncRunId ? 'bg-[var(--databi-primary)]/5' : 'hover:bg-muted/30'}`}
        onClick={() => onOpenDetails(item.syncRunId)}
        disabled={detailsLoading}
        aria-haspopup="dialog"
        aria-busy={opening}
        aria-label={`${selectLabel}: ${label}, ${formatTimestamp(timestamp)}`}
      >
        {renderRowContent(eventType, label, timestamp, details, true, active || opening)}
      </Button>
    );
  };

  const syncItems = items.filter((item) => item.kind === 'sync');
  const eventItems = items.filter((item) => item.kind === 'event');
  const connectionItems = eventItems.filter(
    (item) => item.event.eventType === LogEventType.ConnectionCreated
  );
  const configurationItems = eventItems.filter(
    (item) => item.event.eventType !== LogEventType.ConnectionCreated
  );

  const renderRunDetails = (run: SyncRunDetail) => {
    const active = isActiveRun(run.status);
    const activeCount = run.tables.filter((table) =>
      ['loading', 'writing', 'retrying'].includes(table.status)
    ).length;
    const pendingCount = run.tables.filter((table) => table.status === 'pending').length;
    const failedCount = run.tables.filter((table) => table.status === 'failed').length;

    return (
      <div className="space-y-3">
        <div className="grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
          <span>
            {modal.saveMessages?.syncStartedAt ?? 'Inicio'}: {formatTimestamp(run.startedAt)}
          </span>
          {run.completedAt && (
            <span>
              {modal.saveMessages?.syncCompletedAt ?? 'Finalización'}:{' '}
              {formatTimestamp(run.completedAt)}
            </span>
          )}
        </div>
        <div className="rounded-md border bg-muted/20 p-3 text-sm">
          <p className="font-medium">
            {statusLabels[run.status] ?? run.status}
            {run.progressPercent !== undefined ? ` · ${run.progressPercent}%` : ''}
          </p>
          <p className="text-xs text-muted-foreground">
            {triggerLabels[run.trigger] ?? run.trigger}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {run.completedTableCount}/{run.totalTables} completadas · {activeCount}{' '}
            {modal.saveMessages?.syncActiveTables ?? 'Activas'} · {pendingCount}{' '}
            {modal.saveMessages?.syncPendingTables ?? 'Pendientes'} · {failedCount}{' '}
            {modal.saveMessages?.syncFailedTables ?? 'Fallidas'} ·{' '}
            {run.totalProcessedRows.toLocaleString('es-MX')} {rowsLabel}
            {' · '}
            {(run.totalInsertedRows ?? 0).toLocaleString('es-MX')}{' '}
            {modal.saveMessages?.syncInsertedRows ?? 'nuevas'}
            {' · '}
            {(run.totalUpdatedRows ?? 0).toLocaleString('es-MX')}{' '}
            {modal.saveMessages?.syncUpdatedRows ?? 'actualizadas'}
          </p>
          {run.errorSummary && (
            <p className="mt-1 text-sm text-[var(--color-error)]">
              {errorLabel}: {getSyncErrorText(run.errorSummary, 'run')}
            </p>
          )}
        </div>
        {failedCount > 1 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full"
            disabled={!canRetry || retryingTable !== null}
            onClick={onRetryAll}
            aria-busy={retryingAll}
          >
            {retryingAll ? (
              <>
                <Spinner className="mr-2 size-3" />
                {retryAllProgressLabel}
              </>
            ) : (
              retryAllLabel
            )}
          </Button>
        )}
        <ul className="space-y-2">
          {run.tables.map((table) => {
            const tableLabel = getTableAliasForSource(sourceKey, table.name);
            const unfinished = !active && table.status !== 'completed' && table.status !== 'failed';
            const phaseLabel =
              table.phase && table.phase !== 'unknown'
                ? formatSyncPhase(table.phase, sourceKey, stateLabels)
                : undefined;
            return (
              <li
                key={table.name}
                className="grid min-h-12 w-full min-w-0 cursor-pointer grid-cols-[24px_minmax(0,1fr)] items-start gap-2 overflow-hidden rounded-md border bg-card p-3 text-sm transition-colors hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                role="button"
                tabIndex={0}
                aria-haspopup="dialog"
                aria-label={`${modal.saveMessages?.syncTableRowsOpen ?? 'Ver filas nuevas'}: ${tableLabel}`}
                onClick={() => onOpenTableRows(run.id, table.name)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onOpenTableRows(run.id, table.name);
                  }
                }}
              >
                <span className="mt-0.5 flex size-6 items-center justify-center">
                  {table.status === 'completed' ? (
                    <CheckCircle2 className="size-4 text-[var(--color-ok)]" aria-hidden="true" />
                  ) : table.status === 'failed' || unfinished ? (
                    <XCircle className="size-4 text-[var(--color-error)]" aria-hidden="true" />
                  ) : (
                    <Spinner className="size-4 text-[var(--databi-primary)]" />
                  )}
                </span>
                <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{tableLabel}</p>
                    <p className="text-xs text-muted-foreground">
                      {unfinished
                        ? modal.activitySyncTableUnfinished
                        : (stateLabels[table.status] ?? table.status)}
                      {phaseLabel ? ` · ${phaseLabel}` : ''}
                      {' · '}
                      {table.processedRows.toLocaleString('es-MX')}
                      {table.totalRows !== undefined
                        ? `/${table.totalRows.toLocaleString('es-MX')}`
                        : ''}{' '}
                      {rowsLabel}
                      {' · '}
                      {(table.insertedRows ?? 0).toLocaleString('es-MX')}{' '}
                      {modal.saveMessages?.syncInsertedRows ?? 'nuevas'}
                      {' · '}
                      {(table.updatedRows ?? 0).toLocaleString('es-MX')}{' '}
                      {modal.saveMessages?.syncUpdatedRows ?? 'actualizadas'}
                      {table.progressPercent !== undefined ? ` · ${table.progressPercent}%` : ''}
                    </p>
                    {table.startedAt && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {modal.saveMessages?.syncStartedAt ?? 'Inicio'}:{' '}
                        {formatTimestamp(table.startedAt)}
                        {table.completedAt
                          ? ` · ${modal.saveMessages?.syncCompletedAt ?? 'Finalización'}: ${formatTimestamp(table.completedAt)}`
                          : ''}
                      </p>
                    )}
                    {table.status === 'failed' && (
                      <p className="mt-2 break-words text-xs text-[var(--color-error)]">
                        {errorLabel}: {getSyncErrorText(table.errorMessage, 'table', table.errorCode)}
                      </p>
                    )}
                  </div>
                  {table.status === 'failed' && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!canRetry || retryingTable !== null}
                      onClick={(event) => {
                        event.stopPropagation();
                        onRetry(table.name);
                      }}
                    >
                      {retryingTable === table.name ? (
                        <>
                          <Spinner className="mr-1 size-3" />
                          {retryingLabel}
                        </>
                      ) : (
                        retryLabel
                      )}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        <Dialog open={tableRowsOpen} onOpenChange={onTableRowsOpenChange}>
          <DialogContent
            overlayClassName="z-[80] bg-black/55"
            className="z-[81] max-h-[85vh] w-[calc(100vw-2rem)] max-w-6xl overflow-hidden bg-[var(--card)] opacity-100 shadow-2xl sm:w-full"
            style={{ backgroundColor: 'var(--card)', opacity: 1 }}
          >
            <DialogHeader>
              <DialogTitle>
                {modal.saveMessages?.syncTableRowsTitle ?? 'Filas nuevas'}
                {selectedTableName ? ` · ${getTableAliasForSource(sourceKey, selectedTableName)}` : ''}
              </DialogTitle>
              <DialogDescription>
                {modal.saveMessages?.syncTableRowsDescription ??
                  'Filas insertadas por esta sincronización.'}
              </DialogDescription>
            </DialogHeader>
            {tableRowsError && (
              <p className="text-sm text-[var(--color-error)]" role="status">
                {modal.saveMessages?.syncTableRowsError ??
                  'No se pudieron cargar las filas nuevas.'}
              </p>
            )}
            {tableRowsLoading || !selectedTableRows ? (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
                <Spinner />
                {loadingLabel}
              </div>
            ) : selectedTableRows.items.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                {modal.saveMessages?.syncTableRowsEmpty ?? 'No se insertaron filas nuevas.'}
              </p>
            ) : (
              <>
                <div className="min-h-0 max-h-[55vh] overflow-auto rounded-md border">
                  <table className="min-w-max w-full border-collapse text-sm">
                    <thead className="sticky top-0 z-10 bg-muted">
                      <tr className="border-b">
                        {selectedTableRows.columns.map((column) => (
                          <th
                            key={column.name}
                            className="whitespace-nowrap px-3 py-2 text-left font-medium"
                          >
                            {column.alias || column.name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {selectedTableRows.items.map((row) => (
                        <tr key={row.key} className="border-b last:border-0">
                          {selectedTableRows.columns.map((column) => (
                            <td
                              key={column.name}
                              className="max-w-[28rem] whitespace-nowrap px-3 py-2 align-top"
                            >
                              {formatSyncRowValue(row.values[column.name])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {selectedTableRows.totalPages > 1 && (
                  <div className="flex items-center justify-between">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={selectedTableRows.page <= 1 || tableRowsLoading}
                      onClick={() => onTableRowsPageChange(selectedTableRows.page - 1)}
                    >
                      <ChevronLeft className="size-4" aria-hidden="true" />
                      {previousLabel}
                    </Button>
                    <span className="text-xs text-muted-foreground">
                      {selectedTableRows.page}/{selectedTableRows.totalPages}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={
                        selectedTableRows.page >= selectedTableRows.totalPages || tableRowsLoading
                      }
                      onClick={() => onTableRowsPageChange(selectedTableRows.page + 1)}
                    >
                      {nextLabel}
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                )}
              </>
            )}
          </DialogContent>
        </Dialog>
      </div>
    );
  };

  return (
    <>
      <StepWrapper active={isActive}>
        <SubseccionTitleGroup
          title={modal.logTitle}
          description={<span className="font-semibold text-black">{modal.logDescription}</span>}
          ordinal={5}
        />

        {historyError && (
          <p className="text-sm text-[var(--color-error)]" role="status">
            {modal.saveMessages?.syncHistoryError ?? 'No se pudieron cargar los registros de actividad.'}
          </p>
        )}

        {items.length === 0 && !loading ? (
          <p className="py-4 text-center text-sm text-muted-foreground">{emptyLabel}</p>
        ) : loading && items.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-4 text-sm text-muted-foreground">
            <Spinner />
            {loadingLabel}
          </div>
        ) : (
          <div className="max-h-56 w-full min-w-0 space-y-1.5 overflow-y-auto pr-1">
            {connectionItems.map((item) => renderEvent(item.event))}
            {(page === 1 || syncItems.length > 0) && (
              <section className="space-y-1.5">
                <h3 className="pt-1 text-sm font-medium">{modal.activitySyncTitle}</h3>
                {syncItems.length > 0 ? (
                  syncItems.map(renderSync)
                ) : (
                  <p className="text-xs text-muted-foreground">{modal.activitySyncEmpty}</p>
                )}
              </section>
            )}
            {configurationItems.map((item) => renderEvent(item.event))}
          </div>
        )}

        {totalPages > 1 && (
          <div className="mt-2 flex items-center justify-between">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={page <= 1 || loading}
              onClick={() => onPageChange(page - 1)}
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
              {previousLabel}
            </Button>
            <span className="text-xs text-muted-foreground">
              {page}/{totalPages}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={page >= totalPages || loading}
              onClick={() => onPageChange(page + 1)}
            >
              {nextLabel}
              <ChevronRight className="size-4" aria-hidden="true" />
            </Button>
          </div>
        )}
      </StepWrapper>

      <Dialog open={detailsOpen} onOpenChange={onDetailsOpenChange}>
        <DialogContent
          overlayClassName="z-[70] bg-black/55"
          className="z-[71] max-h-[85vh] w-[calc(100vw-2rem)] max-w-3xl overflow-y-auto bg-[var(--card)] opacity-100 shadow-2xl sm:w-full"
          style={{ backgroundColor: 'var(--card)', opacity: 1 }}
        >
          <DialogHeader>
            <DialogTitle>
              {selectedRun && isActiveRun(selectedRun.status)
                ? modal.logEvents.syncInProgress
                : modal.activitySyncDetailsTitle}
            </DialogTitle>
            <DialogDescription>
              {selectedRun && isActiveRun(selectedRun.status)
                ? modal.activitySyncProgressDescription
                : modal.activitySyncDetailsDescription}
            </DialogDescription>
          </DialogHeader>
          {pollingError && (
            <p className="text-sm text-[var(--color-error)]" role="status">
              {modal.saveMessages.syncPollingError}
            </p>
          )}
          {detailsLoading || !selectedRun ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <Spinner />
              {loadingLabel}
            </div>
          ) : (
            renderRunDetails(selectedRun)
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};

export default StepLog;
