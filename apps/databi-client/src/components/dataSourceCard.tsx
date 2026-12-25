import { Card, CardContent } from '@/components/ui/card';
import { Box, CalendarCheck, CalendarClock, CalendarPlus, Edit, RefreshCw, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusConfig } from '@/config/pagesSchema';
import { StatItem } from '@/components/statItem';
import { ENTITY_CARD_CLASS_NAME } from '@/components/entityCardStyles';
import { EntityStatusBar } from '@/components/entityStatusBar';
import type { NormalizedDataSource } from '@/store/dataSourceSlice';
import { formatDateDDMMYYYY } from '@/utils/dateFormatting';
import { getLocaleTexts } from '@/i18n';

interface DataSourceCardProps {
  source?: NormalizedDataSource & { typeOfOriginFormatted?: string };
  statusConfig?: StatusConfig;
  ariaLabels?: {
    dataSource: string;
    status: string;
    edit: string;
    delete: string;
  };
  onClick?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  loading?: boolean;
}

export function DataSourceCard({
  source,
  statusConfig,
  ariaLabels,
  onClick,
  onEdit,
  onDelete,
  loading = false,
}: DataSourceCardProps) {
  const syncTexts = getLocaleTexts().pages.dataSources.syncCard;
  const sync = source?.sync;
  const syncStatusLabel =
    sync?.status === 'syncing'
      ? syncTexts.syncing
      : sync?.status === 'pending'
        ? syncTexts.pending
        : sync?.status === 'completed'
          ? syncTexts.completed
          : sync?.status === 'partially_completed'
            ? syncTexts.partiallyCompleted
            : sync?.status === 'failed'
              ? syncTexts.failed
              : null;
  const syncProgress =
    sync?.progressPercent !== undefined
      ? `${sync.progressPercent}%`
      : sync
        ? `${sync.completedTableCount}/${sync.totalTables}`
        : null;
  const formatSyncTimestamp = (value: string) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? value
      : `${formatDateDDMMYYYY(value)} ${date.toLocaleTimeString('es-ES', {
          hour: '2-digit',
          minute: '2-digit',
        })}`;
  };
  const safeStatusConfig = statusConfig ?? {
    label: 'Desconocido',
    variant: 'secondary' as const,
    bgColor: 'bg-muted',
    iconColor: 'text-muted-foreground',
    icon: Box,
  };

  return (
    <Card
      className={`${ENTITY_CARD_CLASS_NAME} shrink-0`}
      role="article"
      aria-label={
        loading
          ? ariaLabels?.dataSource
          : `${ariaLabels?.dataSource}: ${source?.name ?? source?.typeOfOriginFormatted ?? source?.typeOfOrigin}`
      }
      onClick={loading ? undefined : onClick}
    >
      <CardContent className="p-0 m-0">
        <div className="flex items-stretch flex-1">
          <EntityStatusBar
            statusConfig={safeStatusConfig}
            ariaLabel={loading ? undefined : `${ariaLabels?.status}: ${safeStatusConfig.label}`}
            loading={loading}
          />

          <div className="flex flex-row items-center sm:flex-wrap flex-1 min-w-0">
            <div className="flex-grow min-w-0 mr-4">
              {loading ? (
                <>
                  <Skeleton className="h-4 w-32 mb-1" />
                  <div className="flex items-center gap-2 mb-1">
                    <Skeleton className="h-3 w-3 rounded-full" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                  <div className="flex items-center gap-2">
                    <Skeleton className="h-3 w-3 rounded-full" />
                    <Skeleton className="h-3 w-20" />
                  </div>
                </>
              ) : (
                <>
                  <h3 className="font-normal truncate text-sm">{source?.name}</h3>
                  <StatItem icon={Box}>
                    {source?.typeOfOriginFormatted ?? source?.typeOfOrigin}
                  </StatItem>
                  <StatItem icon={CalendarPlus} dateTime={String(source?.createdAt)}>
                    {source?.createdAt ? formatDateDDMMYYYY(String(source.createdAt)) : '-'}
                  </StatItem>
                  {syncStatusLabel && sync && (
                    <>
                      <StatItem icon={RefreshCw} dateTime={sync.lastUpdatedAt}>
                        {syncTexts.title}: {syncStatusLabel}
                        {syncProgress ? ` · ${syncProgress}` : ''} ·{' '}
                        {sync.completedTableCount} {syncTexts.completedTables} /{' '}
                        {sync.failedTableCount} {syncTexts.failedTables}
                        {sync.totalProcessedRows > 0
                          ? ` · ${sync.totalProcessedRows} ${syncTexts.rows}`
                          : ''}
                      </StatItem>
                      <StatItem icon={CalendarClock} dateTime={sync.startedAt}>
                        {syncTexts.startedAt}: {formatSyncTimestamp(sync.startedAt)}
                      </StatItem>
                      <StatItem icon={CalendarClock} dateTime={sync.lastUpdatedAt}>
                        {syncTexts.updatedAt}: {formatSyncTimestamp(sync.lastUpdatedAt)}
                      </StatItem>
                      {sync.completedAt && (
                        <StatItem icon={CalendarCheck} dateTime={sync.completedAt}>
                          {syncTexts.completedAt}: {formatSyncTimestamp(sync.completedAt)}
                        </StatItem>
                      )}
                    </>
                  )}
                </>
              )}
            </div>

            {!loading && (
              <div className="flex items-center gap-2 mr-2">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`${ariaLabels?.edit} ${source?.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit?.();
                  }}
                >
                  <Edit className="icon-sm" />
                </Button>

                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`${ariaLabels?.delete} ${source?.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete?.();
                  }}
                >
                  <Trash2 className="icon-sm text-destructive" />
                </Button>
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
