import { Card, CardContent } from '@/components/ui/card';
import { Box, ClockArrowDown, Edit, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusConfig } from '@/config/pagesSchema';
import { StatItem } from '@/components/statItem';
import type { NormalizedDataSource } from '@/store/dataSourceSlice';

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

export function DataSourceCard({
  source,
  statusConfig,
  ariaLabels,
  onClick,
  onEdit,
  onDelete,
  loading = false,
}: DataSourceCardProps) {
  const safeStatusConfig = statusConfig ?? {
    label: 'Desconocido',
    variant: 'secondary' as const,
    bgColor: 'bg-muted',
    iconColor: 'text-muted-foreground',
    icon: Box,
  };

  return (
    <Card
      className="group w-full h-22 rounded-r-none flex flex-col shadow-none p-4 m-0 transition-all duration-[180ms] ease-[cubic-bezier(0.4,0,0.2,1)] hover:bg-muted/50 group-[.no-scale]:active:scale-100 active:scale-[0.99] cursor-pointer overflow-hidden"
      role="article"
      aria-label={
        loading ? ariaLabels?.dataSource : `${ariaLabels?.dataSource}: ${source?.typeOfOrigin}`
      }
      onClick={loading ? undefined : onClick}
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
                  <h3 className="font-normal truncate text-sm">{source?.name}</h3>
                  <StatItem icon={Box}>
                    {source?.typeOfOriginFormatted ?? source?.typeOfOrigin}
                  </StatItem>
                  <StatItem icon={ClockArrowDown} dateTime={String(source?.createdAt)}>
                    {String(source?.createdAt)?.slice(0, 10)}
                  </StatItem>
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

          <StatusBar position="right" statusConfig={safeStatusConfig} loading={loading} />
        </div>
      </CardContent>
    </Card>
  );
}
