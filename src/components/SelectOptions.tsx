import React from 'react';
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
  SelectItem,
} from '@/components/ui/select';
import { ALL_FILTER_VALUE } from '@/components/filters/filterConstants';

type Props = {
  options: Map<number, string>;
  value?: number | undefined | null;
  onChange: (v?: number) => void;
  disabled?: boolean;
  placeholder?: string;
  allLabel?: string;
  className?: string;
};

export function SelectOptions({
  options,
  value,
  onChange,
  disabled,
  placeholder,
  allLabel,
  className,
}: Props) {
  const renderItems = () =>
    Array.from(options.entries()).map(([origin, label]) => (
      <SelectItem key={String(origin)} value={String(origin)}>
        {label}
      </SelectItem>
    ));

  return (
    <Select
      value={value !== undefined && value !== null ? String(value) : allLabel ? ALL_FILTER_VALUE : ''}
      onValueChange={(v) => {
        if (v === ALL_FILTER_VALUE || v === '') return onChange(undefined);
        const n = Number(v);
        onChange(Number.isNaN(n) ? undefined : n);
      }}
      disabled={disabled}
    >
      <SelectTrigger className={className || 'w-full'} aria-label={placeholder}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {allLabel && <SelectItem value={ALL_FILTER_VALUE}>{allLabel}</SelectItem>}
        {renderItems()}
      </SelectContent>
    </Select>
  );
}

export default SelectOptions;
