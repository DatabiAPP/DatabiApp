'use client';

import { ListChecks, ListX } from 'lucide-react';
import { ActionButton } from '@/components/ui/action-button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

interface SelectionActionButtonsProps {
  selectAllLabel: string;
  clearLabel: string;
  onSelectAll: () => void;
  onClear: () => void;
  selectAllDisabled?: boolean;
  clearDisabled?: boolean;
}

export function SelectionActionButtons({
  selectAllLabel,
  clearLabel,
  onSelectAll,
  onClear,
  selectAllDisabled = false,
  clearDisabled = false,
}: SelectionActionButtonsProps) {
  return (
    <div className="flex shrink-0 gap-1">
      <Tooltip>
        <TooltipTrigger asChild>
          <ActionButton
            type="button"
            variant="outline"
            color="primary"
            icon={<ListChecks />}
            aria-label={selectAllLabel}
            disabled={selectAllDisabled}
            onClick={onSelectAll}
          />
        </TooltipTrigger>
        <TooltipContent>{selectAllLabel}</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <ActionButton
            type="button"
            variant="outline"
            color="danger"
            icon={<ListX />}
            aria-label={clearLabel}
            disabled={clearDisabled}
            onClick={onClear}
          />
        </TooltipTrigger>
        <TooltipContent>{clearLabel}</TooltipContent>
      </Tooltip>
    </div>
  );
}
