import React from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface OriginFilterProps {
  value: string;
  options: Map<string, string>;
  onChange: (v: string) => void;
  disabled?: boolean;
  placeholder: string;
  allLabel?: string;
}

export const OriginFilter: React.FC<OriginFilterProps> = ({
  value,
  options,
  onChange,
  disabled,
  placeholder,
  allLabel,
}) => (
  <Select value={value || ''} onValueChange={onChange} disabled={disabled}>
    <SelectTrigger className="w-full" aria-label={placeholder}>
      <SelectValue placeholder={placeholder} />
    </SelectTrigger>
    <SelectContent>
      {allLabel && <SelectItem value="all">{allLabel}</SelectItem>}
      {options && typeof options.entries === 'function'
        ? Array.from(options.entries()).map(([origin, label]) => (
            <SelectItem key={origin} value={origin}>
              {label}
            </SelectItem>
          ))
        : Array.isArray(options)
        ? options.map((origin: string) => (
            <SelectItem key={origin} value={origin}>
              {origin}
            </SelectItem>
          ))
        : null}
    </SelectContent>
  </Select>
);
