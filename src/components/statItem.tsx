import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

interface StatItemProps {
  icon: LucideIcon;
  children: ReactNode;
  dateTime?: string;
  iconTooltip?: string;
}

export function StatItem({ icon: Icon, children, dateTime, iconTooltip }: StatItemProps) {
  const content = dateTime ? (
    <time dateTime={dateTime} className="truncate">
      {children}
    </time>
  ) : (
    <span className="truncate">{children}</span>
  );

  return (
    <p className="text-detail">
      {iconTooltip ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex shrink-0" aria-label={iconTooltip}>
              <Icon className="icon-xs" aria-hidden="true" />
            </span>
          </TooltipTrigger>
          <TooltipContent side="top">{iconTooltip}</TooltipContent>
        </Tooltip>
      ) : (
        <Icon className="icon-xs flex-shrink-0" aria-hidden="true" />
      )}
      {content}
    </p>
  );
}
