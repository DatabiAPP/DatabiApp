'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

type IconStatus = 'inactive' | 'active' | 'error';

const iconStatusClasses: Record<IconStatus, string> = {
  inactive: 'bg-[var(--color-inactive)]',
  active: 'bg-[var(--color-info)]',
  error: 'bg-[var(--color-error)]',
};

export const ExpandableListIcon = ({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) => (
  <span
    className={`inline-flex size-7 shrink-0 items-center justify-center rounded-full transition-colors duration-[750ms] motion-reduce:transition-none ${className}`}
  >
    {children}
  </span>
);

interface ExpandableListItemProps {
  id: string;
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
  expandable?: boolean;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  withBackground?: boolean;
  iconStatus?: IconStatus;
  children?: ReactNode;
}

export const ExpandableListItem = ({
  id,
  title,
  description,
  icon,
  actions,
  expandable = true,
  expanded = false,
  onExpandedChange,
  withBackground = true,
  iconStatus,
  children,
}: ExpandableListItemProps) => {
  const [hasExpanded, setHasExpanded] = useState(expanded);
  useEffect(() => {
    if (expanded) setHasExpanded(true);
  }, [expanded]);

  const headerIcon = iconStatus ? (
    <ExpandableListIcon className={`${iconStatusClasses[iconStatus]} text-white`}>
      {icon}
    </ExpandableListIcon>
  ) : (
    icon
  );

  if (!expandable) {
    return (
      <div
        className={`expandable-list-item rounded-lg border ${withBackground ? 'bg-card' : 'bg-transparent'} px-3 py-1.5`}
      >
        <div className="flex min-h-14 items-center gap-2">
          {headerIcon}
          <span className="ml-3 min-w-0 flex-1 break-words text-sm font-normal">{title}</span>
          {actions && <div className="mr-2 flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
      </div>
    );
  }
  return (
    <Collapsible
      open={expanded}
      onOpenChange={onExpandedChange}
      className={`expandable-list-item no-active-scale rounded-lg border ${withBackground ? 'bg-card hover:bg-muted/30' : 'bg-transparent'} px-3 py-1.5 shadow-none transition-colors`}
    >
      <div className="flex min-h-14 items-center gap-2">
        <CollapsibleTrigger asChild aria-controls={id}>
          <button
            type="button"
            className="flex min-h-14 min-w-0 flex-1 items-center text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {headerIcon}
            <span className="ml-3 min-w-0 flex-1">
              <span className="block truncate text-sm font-normal">{title}</span>
              {description && (
                <span className="flex flex-wrap items-center gap-2 text-detail">{description}</span>
              )}
            </span>
            <ChevronDown
              className={`size-4 shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>
        </CollapsibleTrigger>
        {actions && <div className="mr-2 flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
      <CollapsibleContent id={id} forceMount inert={!expanded} aria-hidden={!expanded}>
        <div className="expandable-list-content" data-state={expanded ? 'open' : 'closed'}>
          <div className="min-h-0 overflow-hidden">
            <div className="mx-1 border-t pb-1.5 pt-3">
              {expanded || hasExpanded ? children : null}
            </div>
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
};
