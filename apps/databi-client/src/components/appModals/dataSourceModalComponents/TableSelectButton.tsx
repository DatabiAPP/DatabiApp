'use client';

import React from 'react';
import { Button } from '@/components/ui/button';

interface TableSelectButtonProps {
  tableKey: string;
  label: string;
  isSelected: boolean;
  onToggle: (tableKey: string) => void;
  readOnly?: boolean;
}

const TableSelectButton = React.memo(function TableSelectButton({
  tableKey,
  label,
  isSelected,
  onToggle,
  readOnly = false,
}: TableSelectButtonProps) {
  return (
    <Button
      type="button"
      variant="outline"
      onClick={() => !readOnly && onToggle(tableKey)}
      aria-pressed={isSelected}
      disabled={readOnly}
      className={`justify-start gap-2 h-auto py-2 bg-card font-normal text-sm ${
        isSelected ? 'border-[var(--databi-primary)]' : ''
      }
     `}
    >
      <div className="w-5 h-5 flex-shrink-0 flex items-center justify-center">
        <div
          className={`w-4 h-4 flex items-center justify-center transition-colors duration-150 motion-reduce:transition-none ${
            isSelected
              ? 'bg-[var(--databi-primary)] border-2 border-[var(--databi-primary)] text-primary-foreground'
              : 'border-2 border-border bg-card'
          } rounded-sm`}
        ></div>
      </div>
      <span className="text-left flex-1 min-w-0 truncate" title={label}>
        {label}
      </span>
    </Button>
  );
});

export default TableSelectButton;
