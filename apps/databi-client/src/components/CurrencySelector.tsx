'use client';

import { useId } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';

export const ALL_CURRENCIES_VALUE = 'ALL';

interface CurrencySelectorProps {
  options: string[];
  value: string;
  label: string;
  allLabel: string;
  allValue?: string;
  className?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}

export default function CurrencySelector({
  options,
  value,
  label,
  allLabel,
  allValue = ALL_CURRENCIES_VALUE,
  className = '',
  disabled = false,
  onChange,
}: CurrencySelectorProps) {
  const selectId = useId();

  return (
    <div className={`min-w-0 flex flex-col gap-1.5 ${className}`}>
      <Label htmlFor={selectId}>{label}</Label>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger id={selectId}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={allValue}>{allLabel}</SelectItem>
          {options.map((option) => (
            <SelectItem key={option} value={option}>
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
