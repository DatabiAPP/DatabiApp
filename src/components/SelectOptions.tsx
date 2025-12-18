import React from 'react';
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
  SelectItem,
} from '@/components/ui/select';

type Props = {
  options: Map<number, string>;
  value?: number | undefined | null;
  onChange: (v?: number) => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
};

export function SelectOptions({
  options,
  value,
  onChange,
  disabled,
  placeholder,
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
      value={value !== undefined && value !== null ? String(value) : ''}
      onValueChange={(v) => {
        if (v === '') return onChange(undefined);
        const n = Number(v);
        onChange(Number.isNaN(n) ? undefined : n);
      }}
      disabled={disabled}
    >
      <SelectTrigger className={className || 'w-full'} aria-label={placeholder}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>{renderItems()}</SelectContent>
    </Select>
  );
}

export default SelectOptions;
