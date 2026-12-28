'use client';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ALL_FILTER_VALUE } from './filterConstants';

interface FilterSelectProps {
  id?: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
  label: string;
  allLabel: string;
  optionLabels?: Record<string, string>;
  disabled?: boolean;
}

export function FilterSelect({
  id,
  value,
  options,
  onChange,
  label,
  allLabel,
  optionLabels,
  disabled,
}: FilterSelectProps) {
  return (
    <Select
      value={value || ALL_FILTER_VALUE}
      onValueChange={(selectedValue) =>
        onChange(selectedValue === ALL_FILTER_VALUE ? '' : selectedValue)
      }
      disabled={disabled || options.length === 0}
    >
      <SelectTrigger id={id} className="w-full" aria-label={label}>
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL_FILTER_VALUE}>{allLabel}</SelectItem>
        {options.map((option) => (
          <SelectItem key={option} value={option}>
            {optionLabels?.[option] ?? option}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
