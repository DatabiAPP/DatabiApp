'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

export function TruncatedTooltipText({
  text,
  className = '',
}: {
  text: string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);

  return (
    <Tooltip
      open={open}
      onOpenChange={(nextOpen) => {
        const el = ref.current;
        setOpen(Boolean(nextOpen && el && el.scrollWidth > el.clientWidth + 1));
      }}
    >
      <TooltipTrigger asChild>
        <span ref={ref} className={`block min-w-0 truncate ${className}`}>
          {text}
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-xs whitespace-normal break-words">
        {text}
      </TooltipContent>
    </Tooltip>
  );
}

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
    className={`inline-flex size-7 shrink-0 items-center justify-center rounded-full transition-colors duration-180 motion-reduce:transition-none ${className}`}
  >
    {children}
  </span>
);

interface ExpandableListItemProps {
  id: string;
  title: ReactNode;
  description?: ReactNode;
  singleLineDescription?: boolean;
  icon?: ReactNode;
  actions?: ReactNode;
  selectable?: boolean;
  selected?: boolean;
  selectionMode?: boolean;
  selectAriaLabel?: string;
  onSelectedChange?: (selected: boolean) => void;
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
  singleLineDescription = false,
  icon,
  actions,
  selectable = false,
  selected = false,
  selectionMode = false,
  selectAriaLabel,
  onSelectedChange,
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
        className={`expandable-list-item shrink-0 rounded-lg border ${withBackground ? 'bg-card' : 'bg-transparent'} px-3 py-1.5`}
      >
        <div className="flex min-h-14 items-center gap-2">
          {headerIcon}
          <span className="ml-3 min-w-0 flex-1 break-words text-sm font-normal">{title}</span>
          {actions && <div className="mr-2 flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
      </div>
    );
  }
  const showCheckbox = selected || selectionMode;

  return (
    <Collapsible
      open={expanded}
      onOpenChange={onExpandedChange}
      className={`expandable-list-item no-active-scale shrink-0 overflow-hidden rounded-lg border ${selected ? 'border-primary/40 bg-primary/[0.03]' : withBackground ? 'bg-card' : 'bg-transparent'} shadow-none transition-colors`}
    >
      <div className="group/row flex min-h-14 items-center gap-1.5 sm:gap-2 transition-colors hover:bg-muted/30 motion-reduce:transition-none">
        {selectable && (
          <div className="flex shrink-0 items-center pl-3 sm:pl-4">
            <button
              type="button"
              role="checkbox"
              aria-checked={selected}
              aria-label={selectAriaLabel}
              onClick={() => onSelectedChange?.(!selected)}
              className="group/check no-active-scale relative inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <span
                className={`inline-flex size-7 items-center justify-center transition-[transform,opacity] duration-150 motion-reduce:transition-none ${
                  showCheckbox
                    ? 'scale-75 opacity-0'
                    : 'scale-100 opacity-100 group-hover/row:scale-75 group-hover/row:opacity-0 group-focus-visible/check:scale-75 group-focus-visible/check:opacity-0'
                }`}
                aria-hidden="true"
              >
                {headerIcon}
              </span>
              <span
                className={`absolute inset-0 inline-flex items-center justify-center rounded-full border-2 transition-[transform,opacity,background-color,border-color] duration-150 motion-reduce:transition-none ${
                  selected
                    ? 'scale-100 border-[var(--databi-primary)] bg-[var(--databi-primary)] text-white opacity-100'
                    : showCheckbox
                      ? 'scale-100 border-muted-foreground/45 bg-background opacity-100 hover:border-[var(--databi-primary)]'
                      : 'scale-75 border-muted-foreground/45 bg-background opacity-0 hover:border-[var(--databi-primary)] group-hover/row:scale-100 group-hover/row:opacity-100 group-focus-visible/check:scale-100 group-focus-visible/check:opacity-100'
                }`}
                aria-hidden="true"
              >
                {selected && <Check className="size-4 stroke-[2.5]" />}
              </span>
            </button>
          </div>
        )}
        <CollapsibleTrigger asChild aria-controls={id}>
          <button
            type="button"
            className={`no-active-scale flex min-h-14 min-w-0 flex-1 items-center py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${selectable ? 'pl-0.5 pr-1 sm:pl-1 sm:pr-3' : 'px-3 sm:px-4'}`}
          >
            {!selectable && headerIcon}
            <span className={`${selectable ? '' : 'ml-3 '}min-w-0 flex-1`}>
              <span className="block truncate text-sm font-normal">{title}</span>
              {description && (
                <span
                  className={`mt-0.5 flex min-w-0 items-center gap-2 text-detail ${
                    singleLineDescription ? 'flex-nowrap overflow-hidden' : 'flex-wrap'
                  }`}
                >
                  {description}
                </span>
              )}
            </span>
          </button>
        </CollapsibleTrigger>
        {actions && (
          <div className="flex shrink-0 items-center gap-0.5">
            {actions}
            <span className="mx-0.5 h-5 w-px bg-border sm:mx-1" aria-hidden="true" />
          </div>
        )}
        <CollapsibleTrigger asChild aria-controls={id}>
          <button
            type="button"
            aria-label={expanded ? 'Contraer' : 'Expandir'}
            className="no-active-scale mr-1.5 inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:mr-2"
          >
            <ChevronDown
              className={`size-4 shrink-0 transition-transform duration-200 ease-out motion-reduce:transition-none ${expanded ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>
        </CollapsibleTrigger>
      </div>
      <CollapsibleContent id={id} forceMount inert={!expanded} aria-hidden={!expanded}>
        <div className="expandable-list-content" data-state={expanded ? 'open' : 'closed'}>
          <div className="min-h-0 overflow-hidden">
            <div className="border-t px-4 pb-4 pt-3">
              {expanded || hasExpanded ? children : null}
            </div>
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
};
