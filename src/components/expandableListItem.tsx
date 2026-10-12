'use client';

import type { ReactNode } from 'react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

interface ExpandableListItemProps {
  id: string;
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  children: ReactNode;
}

export function ExpandableListItem({
  id,
  title,
  description,
  icon,
  actions,
  expanded,
  onExpandedChange,
  children,
}: ExpandableListItemProps) {
  return (
    <Collapsible
      open={expanded}
      onOpenChange={onExpandedChange}
      className="no-active-scale rounded-lg border bg-card px-3 py-1.5 shadow-none transition-colors hover:bg-muted/30"
    >
      <div className="flex min-h-14 items-center gap-2">
        <CollapsibleTrigger asChild aria-controls={id}>
          <button
            type="button"
            className="flex min-h-14 min-w-0 flex-1 items-center text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {icon}
            <span className="ml-3 min-w-0 flex-1">
              <span className="block truncate text-sm font-normal">{title}</span>
              {description && <span className="flex flex-wrap items-center gap-2">{description}</span>}
            </span>
          </button>
        </CollapsibleTrigger>
        {actions && <div className="mr-2 flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
      <CollapsibleContent
        id={id}
        forceMount
        inert={!expanded}
        className="overflow-hidden transition-all duration-500 data-[state=open]:max-h-[1200px] data-[state=open]:opacity-100 data-[state=closed]:max-h-0 data-[state=closed]:opacity-0"
      >
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}