import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { CalendarDays, Clock3, Rows3 } from 'lucide-react';
import { StatItem } from '@/components/statItem';
import { ExpandableListIcon } from '@/components/expandableListItem';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

interface ActivityDetailCardProps {
  icon: LucideIcon;
  title: string;
  date: string;
  time: string;
  dateAriaLabel: string;
  timeAriaLabel: string;
  dateTooltip: string;
  timeTooltip: string;
  changeCount: number;
  changeCountTooltip: string;
  resultLabel: string;
  isSuccessful: boolean;
  fillContent?: boolean;
  headerAction?: ReactNode;
  children?: ReactNode;
}

export function ActivityDetailCard({
  icon: Icon,
  title,
  date,
  time,
  dateAriaLabel,
  timeAriaLabel,
  dateTooltip,
  timeTooltip,
  changeCount,
  changeCountTooltip,
  resultLabel,
  isSuccessful,
  fillContent = false,
  headerAction,
  children,
}: ActivityDetailCardProps) {
  return (
    <section className={`rounded-lg border bg-card px-3 py-1.5 ${fillContent ? 'flex min-h-0 flex-1 flex-col' : ''}`}>
      <header className="flex min-h-14 shrink-0 items-center gap-3">
        <ExpandableListIcon
          className={`${isSuccessful ? 'bg-[var(--color-info)]' : 'bg-[var(--color-error)]'} text-white`}
        >
          <span className="sr-only">{resultLabel}</span>
          <span aria-hidden="true" className="inline-flex items-center justify-center">
            <Icon className="size-4" aria-hidden="true" />
          </span>
        </ExpandableListIcon>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-medium" title={title}>{title}</h3>
          <div className="activity-detail-stats mt-1 flex min-w-0 flex-wrap items-center gap-x-6 gap-y-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <span role="img" aria-label={dateAriaLabel}>
                  <StatItem inline icon={CalendarDays}>{date}</StatItem>
                </span>
              </TooltipTrigger>
              <TooltipContent side="top">{dateTooltip}</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <span role="img" aria-label={timeAriaLabel}>
                  <StatItem inline icon={Clock3}>{time}</StatItem>
                </span>
              </TooltipTrigger>
              <TooltipContent side="top">{timeTooltip}</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <span role="img" aria-label={`${changeCountTooltip}: ${changeCount}`}>
                  <StatItem inline icon={Rows3}>{changeCount}</StatItem>
                </span>
              </TooltipTrigger>
              <TooltipContent side="top">{changeCountTooltip}</TooltipContent>
            </Tooltip>
          </div>
        </div>
        {headerAction ? <div className="shrink-0 self-start pt-1">{headerAction}</div> : null}
      </header>
      {children ? (
      <div className={`mx-1 border-t pb-2 pt-3 ${fillContent ? 'flex min-h-0 flex-1 flex-col' : ''}`}>
          {children}
        </div>
      ) : null}
    </section>
  );
}
