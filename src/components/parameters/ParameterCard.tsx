import { Card, CardContent } from '@/components/ui/card';
import { Sliders, Database, ClockArrowDown, Edit, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { StatItem } from '@/components/statItem';
import { ENTITY_CARD_CLASS_NAME } from '@/components/entityCardStyles';
import type { StatusConfig } from '@/config/pagesSchema';
import type { VirtualParam, VirtualParameterStatus } from '@ikxvxn/databi-sharedtypes';
import { getParameterPresentation } from '@/i18n/sourceAliases';
interface ParameterCardProps {
  parameter?: VirtualParam;
  statusConfig?: Record<VirtualParameterStatus, StatusConfig> | StatusConfig;
  dataSourceName?: string;
  dataSourceOrigin?: string | number;
  ariaLabels?: {
    parameter: string;
    status: string;
    edit: string;
    delete: string;
  };
  onEdit?: () => void;
  onDelete?: () => void;
  loading?: boolean;
}

interface StatusBarProps {
  position: 'left' | 'right';
  statusConfig?: StatusConfig;
  ariaLabel?: string;
  loading?: boolean;
}

function StatusBar({ position, statusConfig, ariaLabel, loading }: StatusBarProps) {
  const isLeft = position === 'left';
  const StatusIcon = statusConfig?.icon;

  const baseClasses = 'self-stretch rounded-none flex items-center justify-center flex-shrink-0';
  const sizeClasses = isLeft ? 'w-8 mr-4 -ml-4 -my-4 rounded-l-xl' : 'w-2 -mr-4 -my-4';

  if (loading) {
    return (
      <div
        className={`${baseClasses} ${sizeClasses} ${isLeft ? 'bg-muted' : 'bg-secondary'}`}
        aria-hidden="true"
      >
        {isLeft && <Skeleton className="h-5 w-5 rounded-full" />}
      </div>
    );
  }

  return (
    <div
      className={`${baseClasses} ${sizeClasses} ${statusConfig?.bgColor}`}
      role={isLeft ? 'status' : undefined}
      aria-label={ariaLabel}
      aria-hidden={!isLeft}
    >
      {isLeft && StatusIcon && (
        <StatusIcon className={`icon-sm ${statusConfig?.iconColor}`} aria-hidden="true" />
      )}
    </div>
  );
}

export function ParameterCard({
  parameter,
  statusConfig,
  dataSourceName,
  dataSourceOrigin,
  ariaLabels,
  onEdit,
  onDelete,
  loading = false,
}: ParameterCardProps) {
  const displayStatus = parameter?.status as VirtualParameterStatus | undefined;
  const presentation = parameter
    ? getParameterPresentation(dataSourceOrigin, parameter.tableName, parameter.name)
    : undefined;
  const displayName = presentation?.name ?? parameter?.name;

  // Resolver el statusConfig correcto según displayStatus
  const resolvedStatusConfig =
    statusConfig &&
    typeof statusConfig === 'object' &&
    displayStatus &&
    'configuring' in statusConfig
      ? (statusConfig as Record<VirtualParameterStatus, StatusConfig>)[displayStatus]
      : (statusConfig as StatusConfig | undefined);

  const safeStatusConfig = resolvedStatusConfig ?? {
    label: 'Configurando',
    variant: 'secondary' as const,
    bgColor: 'bg-muted',
    iconColor: 'text-muted-foreground',
    icon: Sliders,
  };

  return (
    <Card
      className={ENTITY_CARD_CLASS_NAME}
      role="article"
      aria-label={loading ? ariaLabels?.parameter : `${ariaLabels?.parameter}: ${displayName}`}
      onClick={loading ? undefined : onEdit}
    >
      <CardContent className="p-0 m-0">
        <div className="flex items-stretch flex-1">
          <StatusBar
            position="left"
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
                  <h3 className="font-normal truncate text-sm">{displayName}</h3>
                  <StatItem icon={Database}>
                    {dataSourceName ?? parameter?.externalDbId} ·{' '}
                    {presentation?.table ?? parameter?.tableName}
                  </StatItem>
                  <StatItem
                    icon={ClockArrowDown}
                    dateTime={
                      typeof parameter?.createdAt === 'string'
                        ? parameter.createdAt
                        : parameter?.createdAt
                          ? String(parameter.createdAt)
                          : undefined
                    }
                  >
                    {(typeof parameter?.createdAt === 'string'
                      ? parameter.createdAt
                      : parameter?.createdAt
                        ? String(parameter.createdAt)
                        : ''
                    )?.slice(0, 10)}
                  </StatItem>
                </>
              )}
            </div>

            {!loading && (
              <div className="flex items-center gap-2 mr-2">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`${ariaLabels?.edit} ${displayName}`}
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
                  aria-label={`${ariaLabels?.delete} ${displayName}`}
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

          <StatusBar position="right" statusConfig={safeStatusConfig} loading={loading} />
        </div>
      </CardContent>
    </Card>
  );
}
