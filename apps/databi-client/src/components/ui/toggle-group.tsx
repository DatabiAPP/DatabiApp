'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

type ToggleGroupContextValue = {
  value: string;
  onValueChange: (value: string) => void;
  disabled?: boolean;
};

const ToggleGroupContext = React.createContext<ToggleGroupContextValue | null>(null);

interface ToggleGroupProps extends React.HTMLAttributes<HTMLDivElement> {
  value: string;
  onValueChange: (value: string) => void;
  disabled?: boolean;
}

function ToggleGroup({
  value,
  onValueChange,
  disabled,
  className,
  children,
  ...props
}: ToggleGroupProps) {
  return (
    <ToggleGroupContext.Provider value={{ value, onValueChange, disabled }}>
      <div
        data-slot="toggle-group"
        role="group"
        className={cn(
          'inline-flex h-9 w-fit items-center gap-1 rounded-md border bg-muted/30 p-1',
          className
        )}
        {...props}
      >
        {children}
      </div>
    </ToggleGroupContext.Provider>
  );
}

interface ToggleGroupItemProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  value: string;
}

function ToggleGroupItem({
  value,
  disabled,
  className,
  onClick,
  children,
  ...props
}: ToggleGroupItemProps) {
  const ctx = React.useContext(ToggleGroupContext);
  if (!ctx) {
    throw new Error('<ToggleGroupItem> must be used within <ToggleGroup>.');
  }
  const active = ctx.value === value;
  const isDisabled = disabled || ctx.disabled;

  return (
    <button
      type="button"
      data-slot="toggle-group-item"
      data-state={active ? 'on' : 'off'}
      aria-pressed={active}
      disabled={isDisabled}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented && !isDisabled) {
          ctx.onValueChange(value);
        }
      }}
      className={cn(
        'inline-flex h-7 items-center justify-center rounded-sm px-3 text-sm font-medium transition-[color,background-color,box-shadow] motion-reduce:transition-none',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50',
        active
          ? 'bg-background text-foreground shadow-xs'
          : 'text-muted-foreground hover:text-foreground',
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export { ToggleGroup, ToggleGroupItem };
