import React from 'react';
import SelectOptions from '@/components/SelectOptions';

interface OriginFilterProps {
  value?: number | undefined;
  options: Map<number, string>;
  onChange: (v?: number) => void;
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
  <SelectOptions
    options={options}
    value={value}
    onChange={onChange}
    disabled={disabled}
    placeholder={placeholder}
    allLabel={allLabel}
  />
);
