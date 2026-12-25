'use client';

import type { ReactNode } from 'react';
import { ListChecks } from 'lucide-react';
import { ActionButton } from '@/components/ui/action-button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

export interface SelectionBulkAction {
  key: string;
  label: string;
  ariaLabel: string;
  tooltip?: string;
  icon: ReactNode;
  color?: 'primary' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

interface SelectionBulkBarProps {
  open: boolean;
  selectedLabel: string;
  ariaLabel: string;
  isMobile: boolean;
  actions: SelectionBulkAction[];
}

export function SelectionBulkBar({
  open,
  selectedLabel,
  ariaLabel,
  isMobile,
  actions,
}: SelectionBulkBarProps) {
  return (
    <div
      className="expandable-list-content shrink-0"
      data-state={open ? 'open' : 'closed'}
      aria-hidden={!open}
      inert={!open}
    >
      <div className="min-h-0 overflow-hidden">
        <div
          role="region"
          aria-label={ariaLabel}
          className="flex items-center justify-between gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2"
        >
          <span className="inline-flex min-w-0 items-center gap-2 text-sm font-medium text-foreground">
            <ListChecks className="size-4 shrink-0 text-[var(--databi-primary)]" aria-hidden="true" />
            <span className="truncate">{selectedLabel}</span>
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            {actions.map((action) => {
              const button = (
                <ActionButton
                  key={action.key}
                  type="button"
                  variant="outline"
                  color={action.color ?? 'primary'}
                  icon={action.icon}
                  aria-label={action.ariaLabel}
                  loading={action.loading}
                  disabled={action.disabled}
                  onClick={action.onClick}
                >
                  {isMobile ? undefined : action.label}
                </ActionButton>
              );

              if (isMobile || action.tooltip) {
                return (
                  <Tooltip key={action.key}>
                    <TooltipTrigger asChild>{button}</TooltipTrigger>
                    <TooltipContent side="top">{action.tooltip ?? action.ariaLabel}</TooltipContent>
                  </Tooltip>
                );
              }
              return button;
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
