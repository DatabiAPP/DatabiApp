'use client';

import { CheckCircle2, Circle, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { getTableAliasForSource, type SourceAliasTarget } from '@/i18n/sourceAliases';
import { getSyncErrorText } from '@/utils/syncErrorPresentation';
import type { SyncRunDetail, SyncTableStatus } from '@ikxvxn/databi-sharedtypes';

interface ManualSyncProgressListProps {
  title: string;
  sourceKey: SourceAliasTarget;
  progress: SyncRunDetail;
  stateLabels: Record<string, string>;
  rowsLabel: string;
  errorLabel: string;
  retryLabel: string;
  retryingLabel: string;
  retryingTable: string | null;
  onRetry: (tableName: string) => void;
  startedLabel: string;
  updatedLabel: string;
  completedLabel: string;
  overallStatusLabel: string;
  progressLabel: string;
  indeterminateLabel: string;
  activeLabel: string;
  pendingLabel: string;
  failedLabel: string;
}

function StateIcon({ state }: { state: SyncTableStatus }) {
  switch (state) {
    case 'loading':
    case 'writing':
    case 'retrying':
      return <Spinner className="text-[var(--color-info)]" />;
    case 'completed':
      return <CheckCircle2 className="size-4 text-[var(--color-ok)]" aria-hidden="true" />;
    case 'failed':
      return <XCircle className="size-4 text-[var(--color-error)]" aria-hidden="true" />;
    default:
      return <Circle className="size-4 text-muted-foreground" aria-hidden="true" />;
  }
}

export function ManualSyncProgressList({
  title,
  sourceKey,
  progress,
  stateLabels,
  rowsLabel,
  errorLabel,
  retryLabel,
  retryingLabel,
  retryingTable,
  onRetry,
  startedLabel,
  updatedLabel,
  completedLabel,
  overallStatusLabel,
  progressLabel,
  indeterminateLabel,
  activeLabel,
  pendingLabel,
  failedLabel,
}: ManualSyncProgressListProps) {
  if (progress.tables.length === 0) return null;
  const activeCount = progress.tables.filter((table) =>
    ['loading', 'writing', 'retrying'].includes(table.status)
  ).length;
  const pendingCount = progress.tables.filter((table) => table.status === 'pending').length;

  return (
    <div className="rounded-md border p-3 text-sm" aria-live="polite">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div>
          <p className="font-medium">{title}</p>
          <p className="text-xs text-muted-foreground">
            {overallStatusLabel} · {progressLabel}:{' '}
            {progress.progressPercent !== undefined
              ? `${progress.progressPercent}%`
              : indeterminateLabel}
          </p>
          <p className="text-xs text-muted-foreground">
            {activeLabel}: {activeCount} · {pendingLabel}: {pendingCount} · {failedLabel}:{' '}
            {progress.failedTableCount}
          </p>
        </div>
        <span className="text-muted-foreground">
          {progress.completedTableCount}/{progress.totalTables}
        </span>
      </div>
      <ul className="flex flex-col gap-2">
        {progress.tables.map((table) => (
          <li key={table.name} className="flex items-start gap-2">
            <StateIcon state={table.status} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate">{getTableAliasForSource(sourceKey, table.name)}</span>
                <span
                  className={
                    table.status === 'failed'
                      ? 'text-[var(--color-error)]'
                      : 'text-muted-foreground'
                  }
                >
                  {stateLabels[table.status] ?? table.status}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  {table.phase && table.phase !== 'unknown'
                    ? `· ${formatSyncPhase(table.phase, sourceKey, stateLabels)} · `
                    : ''}
                  {table.processedRows}
                  {table.totalRows !== undefined ? `/${table.totalRows}` : ''} {rowsLabel}
                  {table.status === 'failed'
                    ? ` · ${errorLabel}: ${getSyncErrorText(table.errorMessage, 'table', table.errorCode)}`
                    : ''}
                </span>
                {table.status === 'failed' && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2"
                    disabled={retryingTable !== null}
                    onClick={() => onRetry(table.name)}
                  >
                    {retryingTable === table.name ? retryingLabel : retryLabel}
                  </Button>
                )}
                <span className="shrink-0">
                  {table.progressPercent !== undefined
                    ? `${table.progressPercent}%`
                    : indeterminateLabel}
                </span>
              </div>
              <div className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                {table.startedAt && (
                  <span>
                    {startedLabel}: {formatSyncTimestamp(table.startedAt)}
                  </span>
                )}
                {table.lastUpdatedAt && table.status !== 'completed' && (
                  <span>
                    {updatedLabel}: {formatSyncTimestamp(table.lastUpdatedAt)}
                  </span>
                )}
                {table.completedAt && (
                  <span>
                    {completedLabel}: {formatSyncTimestamp(table.completedAt)}
                  </span>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function formatSyncTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${date.toLocaleDateString('es-ES')} ${date.toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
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
