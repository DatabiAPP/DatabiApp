import { Card, CardContent } from '@/components/ui/card';
import { Box, ClockArrowDown } from 'lucide-react';
import { StatusConfig } from '@/config/pagesSchema';
import type { NormalizedDataSource } from '@/store/dataSourceSlice';

interface DataSourceCardProps {
  source: NormalizedDataSource & { typeOfOriginFormatted?: string };
  statusConfig: StatusConfig;
  ariaLabels: {
    dataSource: string;
    status: string;
  };
  onClick?: () => void;
}

interface StatusBarProps {
  position: 'left' | 'right';
  statusConfig: StatusConfig;
  ariaLabel?: string;
}

function StatusBar({ position, statusConfig, ariaLabel }: StatusBarProps) {
  const isLeft = position === 'left';
  const StatusIcon = statusConfig.icon;

  const baseClasses =
    'self-stretch -my-2 rounded-none flex items-center justify-center flex-shrink-0';
  const sizeClasses = isLeft ? 'w-8 mr-4 -ml-2 rounded-l-md' : 'w-2 -mr-2';

  return (
    <div
      className={`${baseClasses} ${sizeClasses} ${statusConfig.bgColor}`}
      role={isLeft ? 'status' : undefined}
      aria-label={ariaLabel}
      aria-hidden={!isLeft}
    >
      {isLeft && <StatusIcon className={`icon-sm ${statusConfig.iconColor}`} aria-hidden="true" />}
    </div>
  );
}

export function DataSourceCard({ source, statusConfig, ariaLabels, onClick }: DataSourceCardProps) {
  const safeStatusConfig = statusConfig ?? {
    label: 'Desconocido',
    variant: 'secondary',
    bgColor: 'bg-muted',
    iconColor: 'text-muted-foreground',
    icon: Box,
  };

  return (
    <Card
      className="w-full rounded-r-none flex flex-col shadow-none p-2 m-0 transition-all duration-[180ms] ease-[cubic-bezier(0.4,0,0.2,1)] hover:bg-muted/50 active:scale-[0.99] cursor-pointer overflow-hidden"
      role="article"
      aria-label={`${ariaLabels.dataSource}: ${source.typeOfOrigin}`}
      onClick={onClick}
    >
      <CardContent className="p-0 m-0">
        <div className="flex items-stretch flex-1">
          <StatusBar
            position="left"
            statusConfig={safeStatusConfig}
            ariaLabel={`${ariaLabels.status}: ${safeStatusConfig.label}`}
          />

          <div className="flex flex-row items-center sm:flex-wrap flex-1 min-w-0">
            <div className="flex-grow min-w-0 mr-4">
              <h3 className="font-normal truncate text-sm">{source.name}</h3>
              <p className="text-detail">
                <Box className="icon-xs" aria-hidden="true" />
                <span>{source.typeOfOriginFormatted ?? source.typeOfOrigin}</span>
              </p>

              <p className="text-detail">
                <ClockArrowDown className="icon-xs" aria-hidden="true" />
                <time dateTime={String(source.createdAt)}>
                  {String(source.createdAt)?.slice(0, 10)}
                </time>
              </p>
            </div>

            <StatusBar position="right" statusConfig={safeStatusConfig} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
