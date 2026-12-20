import React from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ALL_FILTER_VALUE } from '@/components/filters/filterConstants';

interface StatusFilterProps {
  value: string;
  options: string[];
  onChange: (v: string) => void;
  disabled?: boolean;
  placeholder: string;
  statusLabels: Record<string, string>;
  allLabel?: string;
}

export const StatusFilter: React.FC<StatusFilterProps> = ({
  value,
  options,
  onChange,
  disabled,
  placeholder,
  statusLabels,
  allLabel,
}) => (
  <Select
    value={value || (allLabel ? ALL_FILTER_VALUE : '')}
    onValueChange={(selectedValue) =>
      onChange(selectedValue === ALL_FILTER_VALUE ? '' : selectedValue)
    }
    disabled={disabled || options.length === 0}
  >
    <SelectTrigger className="w-full" aria-label={placeholder}>
      <SelectValue placeholder={placeholder} />
    </SelectTrigger>
    <SelectContent>
      {allLabel && <SelectItem value={ALL_FILTER_VALUE}>{allLabel}</SelectItem>}
      {options.map((status) => (
        <SelectItem key={status} value={status}>
          {statusLabels[status] ?? status}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
);
