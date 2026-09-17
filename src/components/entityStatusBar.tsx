import { Skeleton } from '@/components/ui/skeleton';
import type { StatusConfig } from '@/config/pagesSchema';

interface EntityStatusBarProps {
  statusConfig?: StatusConfig;
  icon?: StatusConfig['icon'];
  ariaLabel?: string;
  loading?: boolean;
}

export function EntityStatusBar({ statusConfig, icon, ariaLabel, loading }: EntityStatusBarProps) {
  const StatusIcon = icon ?? statusConfig?.icon;
  const baseClasses =
    'self-stretch w-8 mr-4 -ml-4 -my-6 rounded-l-lg flex items-center justify-center flex-shrink-0';

  if (loading) {
    return (
      <div className={`${baseClasses} bg-muted`} aria-hidden="true">
        <Skeleton className="h-5 w-5 rounded-full" />
      </div>
    );
  }

  return (
    <div className={`${baseClasses} ${statusConfig?.bgColor}`} role="status" aria-label={ariaLabel}>
      {StatusIcon && (
        <StatusIcon className={`icon-sm ${statusConfig?.iconColor}`} aria-hidden="true" />
      )}
    </div>
  );
}
