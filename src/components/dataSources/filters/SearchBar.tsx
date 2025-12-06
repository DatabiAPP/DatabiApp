import React from 'react';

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
  <input
    type="text"
    placeholder={placeholder}
    aria-label={ariaLabel || placeholder}
    value={value ?? ''}
    onChange={(e) => onChange(e.target.value)}
    className="flex-1 h-9 rounded-md px-3 py-1 text-base shadow-xs border border-input bg-transparent focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground disabled:opacity-50 disabled:cursor-not-allowed"
    disabled={disabled}
  />
);
