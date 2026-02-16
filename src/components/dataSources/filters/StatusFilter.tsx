import React from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface StatusFilterProps {
  value: string;
  options: string[];
  onChange: (v: string) => void;
  disabled?: boolean;
  placeholder: string;
  statusLabels: Record<string, string>;
}

export const StatusFilter: React.FC<StatusFilterProps> = ({
  value,
  options,
  onChange,
  disabled,
  placeholder,
  statusLabels,
}) => (
  <Select value={value || ''} onValueChange={onChange} disabled={disabled}>
    <SelectTrigger className="w-full" aria-label={placeholder}>
      <SelectValue placeholder={placeholder} />
    </SelectTrigger>
    <SelectContent>
      {options.map((status) => (
        <SelectItem key={status} value={status}>
          {statusLabels[status] ?? status}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
);
