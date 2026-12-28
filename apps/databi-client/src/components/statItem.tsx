import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

interface StatItemProps {
  icon: LucideIcon;
  children: ReactNode;
  dateTime?: string;
  iconTooltip?: string;
  iconClassName?: string;
  inline?: boolean;
}

export function StatItem({ icon: Icon, children, dateTime, iconTooltip, iconClassName, inline = false }: StatItemProps) {
  const Container = inline ? 'span' : 'p';
  const content = dateTime ? (
    <time dateTime={dateTime} className="truncate">
      {children}
    </time>
  ) : (
    <span className="truncate">{children}</span>
  );

  return (
    <Container className="text-detail">
      {iconTooltip ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex shrink-0" aria-label={iconTooltip}>
              <Icon className={cn('icon-xs', iconClassName)} aria-hidden="true" />
            </span>
          </TooltipTrigger>
          <TooltipContent side="top">{iconTooltip}</TooltipContent>
        </Tooltip>
      ) : (
        <Icon className={cn('icon-xs flex-shrink-0', iconClassName)} aria-hidden="true" />
      )}
      {content}
    </Container>
  );
}
