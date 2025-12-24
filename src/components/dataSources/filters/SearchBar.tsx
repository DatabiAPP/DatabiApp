import React from 'react';
import { Input } from '@/components/ui/input';

interface SearchBarProps {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  disabled?: boolean;
  ariaLabel?: string;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  value,
  onChange,
  placeholder,
  disabled,
  ariaLabel,
}) => (
  <Input
    placeholder={placeholder}
    aria-label={ariaLabel || placeholder}
    value={value ?? ''}
    onChange={(e) => onChange(e.target.value)}
    disabled={disabled}
  />
);
