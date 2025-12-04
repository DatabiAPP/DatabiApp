import { Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useState } from 'react';

interface SearchInputProps {
  placeholder: string;
  ariaLabel: string;
  clearAriaLabel: string;
  onChange?: (value: string) => void;
  className?: string;
}

export function SearchInput({
  placeholder,
  ariaLabel,
  clearAriaLabel,
  onChange,
  className = '',
}: SearchInputProps) {
  const [value, setValue] = useState('');

  const handleChange = (newValue: string) => {
    setValue(newValue);
    onChange?.(newValue);
  };

  const handleClear = () => {
    setValue('');
    onChange?.('');
  };

  return (
    <div className={`relative ${className}`}>
      <Search
        className="absolute left-3 top-1/2 icon-sm -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        type="text"
        placeholder={placeholder}
        className="pl-9 pr-9"
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => handleChange(e.target.value)}
      />
      {value && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7 p-0 hover:bg-muted"
          onClick={handleClear}
          aria-label={clearAriaLabel}
        >
          <X className="icon-sm text-muted-foreground" />
        </Button>
      )}
    </div>
  );
}
