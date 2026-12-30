'use client';

import { ArrowDown, ArrowUp, Info } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { getLocaleTexts } from '@/i18n';

interface TagValueListProps {
  items: string[];
  maxVisible?: number;
}

export function TagValueList({ items, maxVisible = 12 }: TagValueListProps) {
  if (items.length === 0) {
    return <span className="text-muted-foreground">-</span>;
  }

  const hiddenCount = Math.max(0, items.length - maxVisible);
  const visibleItems = hiddenCount > 0 ? items.slice(0, maxVisible) : items;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {visibleItems.map((entry, idx) => (
        <Badge key={`${entry}:${idx}`} variant="secondary" className="max-w-full whitespace-normal font-normal [overflow-wrap:anywhere]">
          {entry}
        </Badge>
      ))}
      {hiddenCount > 0 ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={`+${hiddenCount}`}
              className="inline-flex items-center gap-1 rounded-md border border-border px-1.5 py-0.5 text-xs text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Info className="size-3.5" aria-hidden="true" />
              <span>+{hiddenCount}</span>
            </button>
          </TooltipTrigger>
          <TooltipContent side="top" className="max-w-xs whitespace-normal">
            <ul className="list-disc space-y-0.5 pl-4 text-xs">
              {items.map((entry, idx) => (
                <li key={`${entry}:${idx}`}>{entry}</li>
              ))}
            </ul>
          </TooltipContent>
        </Tooltip>
      ) : null}
    </div>
  );
}

interface SortDirectionValueProps {
  direction: 'asc' | 'desc';
  label?: string;
}

export function SortDirectionValue({ direction, label }: SortDirectionValueProps) {
  const ariaLabels = getLocaleTexts().common.ariaLabels;
  const resolvedLabel =
    label ?? (direction === 'desc' ? ariaLabels.sortDescending : ariaLabels.sortAscending);
  const Icon = direction === 'desc' ? ArrowDown : ArrowUp;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex items-center gap-1 text-sm font-normal">
          <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="sr-only">{resolvedLabel}</span>
        </span>
      </TooltipTrigger>
      <TooltipContent side="top">{resolvedLabel}</TooltipContent>
    </Tooltip>
  );
}
