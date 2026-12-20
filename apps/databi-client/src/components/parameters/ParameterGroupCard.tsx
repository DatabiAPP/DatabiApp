import { CalendarPlus, Database, Table2 } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { StatItem } from '@/components/statItem';
import { ParameterCardShell } from '@/components/parameters/ParameterCardShell';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { VirtualParam, VirtualParameterStatus } from '@ikxvxn/databi-sharedtypes';
import type { StatusConfig } from '@/config/pagesSchema';
import { formatDateDDMMYYYY } from '@/utils/dateFormatting';

interface ParameterGroupCardProps {
  tableLabel: string;
  dataSourceName: string;
  dataSourceCreatedAt?: Date | string;
  parameters: VirtualParam[];
  statusConfig: Record<VirtualParameterStatus, StatusConfig>;
  loading?: boolean;
  onOpen: () => void;
}

export function ParameterGroupCard({
  tableLabel,
  dataSourceName,
  dataSourceCreatedAt,
  parameters,
  statusConfig,
  loading = false,
  onOpen,
}: ParameterGroupCardProps) {
  const statusCounts = Object.fromEntries(
    Object.keys(statusConfig).map((status) => [status, 0])
  ) as Record<VirtualParameterStatus, number>;
  const visibleStatuses = (Object.keys(statusConfig) as VirtualParameterStatus[]).filter(
    (status) => status !== 'initializing' && status !== 'deleting'
  );
  for (const parameter of parameters) {
    const status = parameter.status as VirtualParameterStatus;
    if (status in statusCounts) statusCounts[status] += 1;
  }

  const dominantStatus =
    statusCounts.error > 0
      ? 'error'
      : visibleStatuses.reduce(
          (current, status) => (statusCounts[status] > statusCounts[current] ? status : current),
          visibleStatuses[0] ?? 'configuring'
        );
  const dominantStatusConfig = statusConfig[dominantStatus];
  const createdAtValue =
    dataSourceCreatedAt instanceof Date ? dataSourceCreatedAt.toISOString() : dataSourceCreatedAt;
  const createdAt = createdAtValue ? formatDateDDMMYYYY(createdAtValue) : undefined;

  return (
    <ParameterCardShell
      statusConfig={dominantStatusConfig}
      statusIcon={Table2}
      statusAriaLabel={`Estado predominante: ${dominantStatusConfig.label}`}
      ariaLabel={`${tableLabel} · ${dataSourceName}`}
      onClick={onOpen}
      interactive
      loading={loading}
    >
      {loading ? (
        <>
          <Skeleton className="mb-1 h-4 w-52" />
          <Skeleton className="mb-1 h-3 w-32" />
          <Skeleton className="mb-1 h-3 w-24" />
          <div className="mt-1 flex gap-2">
            {visibleStatuses.map((status) => (
              <Skeleton key={status} className="h-3 w-5" />
            ))}
          </div>
        </>
      ) : (
        <div className="flex w-full min-w-0 items-center gap-4">
          <div className="min-w-0 flex-1">
            <h3 className="font-normal truncate text-sm">{tableLabel}</h3>
            <StatItem icon={Database}>{dataSourceName}</StatItem>
            {createdAt && (
              <StatItem icon={CalendarPlus} dateTime={String(createdAtValue)}>
                {createdAt}
              </StatItem>
            )}
          </div>
          <div
            className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-2"
            aria-label="Estados de los parámetros"
          >
            {visibleStatuses.map((status) => {
              const config = statusConfig[status];
              const StatusIcon = config.icon;
              const count = statusCounts[status];
              return (
                <Tooltip key={status}>
                  <TooltipTrigger asChild>
                    <span
                      className="inline-flex items-center gap-1 text-xs text-muted-foreground"
                      aria-label={`${config.label}: ${count}`}
                    >
                      <span
                        className={`inline-flex size-5 items-center justify-center rounded-full ${config.bgColor}`}
                      >
                        <StatusIcon className={`size-3 ${config.iconColor}`} aria-hidden="true" />
                      </span>
                      <span>{count}</span>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="top">{config.label}</TooltipContent>
                </Tooltip>
              );
            })}
          </div>
        </div>
      )}
    </ParameterCardShell>
  );
}
