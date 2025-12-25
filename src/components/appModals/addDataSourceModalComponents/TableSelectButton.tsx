'use client';

import React from 'react';
import { Button } from '@/components/ui/button';

interface TableSelectButtonProps {
  tableKey: string;
  label: string;
  isSelected: boolean;
  onToggle: (tableKey: string) => void;
}

const TableSelectButton = React.memo(function TableSelectButton({
  tableKey,
  label,
  isSelected,
  onToggle,
}: TableSelectButtonProps) {
  return (
    <Button
      type="button"
      variant="outline"
      onClick={() => onToggle(tableKey)}
      aria-pressed={isSelected}
      className={`cursor-pointer justify-start gap-2 h-auto py-2 bg-white hover:bg-[var(--databi-primary)]/10 hover:border-[var(--databi-primary)]/30 font-normal text-sm ${
        isSelected ? 'border-[var(--databi-primary)]' : ''
      }`}
    >
      <div className="w-5 h-5 flex-shrink-0 flex items-center justify-center">
        <div
          className={`w-4 h-4 flex items-center justify-center transition-all ${
            isSelected
              ? 'bg-[var(--databi-primary)] border-2 border-[var(--databi-primary)] text-white'
              : 'border-2 border-gray-300 bg-white'
          } rounded-sm`}
        />
      </div>
      <span className="text-left flex-1">{label}</span>
    </Button>
  );
});

export default TableSelectButton;
