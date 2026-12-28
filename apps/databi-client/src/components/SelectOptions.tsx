import React from 'react';
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
  SelectItem,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { ALL_FILTER_VALUE } from '@/components/filters/filterConstants';

type Props = {
  id?: string;
  options: Map<number, string>;
  value?: number | undefined | null;
  onChange: (v?: number) => void;
  disabled?: boolean;
  loading?: boolean;
  placeholder?: string;
  allLabel?: string;
  className?: string;
  size?: 'xs' | 'sm' | 'default';
};

export function SelectOptions({
  id,
  options,
  value,
  onChange,
  disabled,
  loading = false,
  placeholder,
  allLabel,
  className,
  size = 'default',
}: Props) {
  const renderItems = () =>
    Array.from(options.entries()).map(([origin, label]) => (
      <SelectItem key={String(origin)} value={String(origin)}>
        {label}
      </SelectItem>
    ));

  if (loading) {
    return (
      <Skeleton
        role="status"
        aria-busy="true"
        aria-label={placeholder}
        className={className ? `h-9 ${className}` : 'h-9 w-full'}
      />
    );
  }

  return (
    <Select
      value={value !== undefined && value !== null ? String(value) : allLabel ? ALL_FILTER_VALUE : ''}
      onValueChange={(v) => {
        if (v === ALL_FILTER_VALUE || v === '') return onChange(undefined);
        const n = Number(v);
        onChange(Number.isNaN(n) ? undefined : n);
      }}
      disabled={disabled || options.size === 0}
    >
      <SelectTrigger
        id={id}
        size={size}
        className={className || 'w-full'}
        aria-label={id ? undefined : placeholder}
      >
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
