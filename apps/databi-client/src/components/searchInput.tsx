import { Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

interface SearchInputProps {
  id?: string;
  name?: string;
  type?: 'text' | 'search';
  placeholder: string;
  ariaLabel: string;
  clearAriaLabel: string;
  value: string;
  onChange?: (value: string) => void;
  className?: string;
  disabled?: boolean;
  maxLength?: number;
}

export function SearchInput({
  id,
  name,
  type = 'text',
  placeholder,
  ariaLabel,
  clearAriaLabel,
  value,
  onChange,
  className = '',
  disabled = false,
  maxLength,
}: SearchInputProps) {
  const handleChange = (newValue: string) => {
    onChange?.(newValue);
  };

  const handleClear = () => {
    onChange?.('');
  };

  return (
    <div className={`relative ${className}`}>
      <Search
        className="absolute left-3 top-1/2 icon-sm -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        id={id}
        name={name}
        type={type}
        placeholder={placeholder}
        className="appearance-none pl-9 pr-9 [&::-webkit-search-cancel-button]:appearance-none"
        aria-label={ariaLabel}
        value={value}
        maxLength={maxLength}
        onChange={(e) => handleChange(e.target.value)}
        disabled={disabled}
      />
      {value && !disabled && (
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
