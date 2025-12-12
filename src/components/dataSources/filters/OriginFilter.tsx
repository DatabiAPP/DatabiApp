import React from 'react';
import { SelectOptions } from '@/components/SelectOptions';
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
      <SelectOptions options={options} />
    </SelectContent>
  </Select>
);
