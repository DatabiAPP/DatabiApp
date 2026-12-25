'use client';

import { forwardRef, type InputHTMLAttributes } from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>;

const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className, checked, disabled, ...props }, ref) => (
    <span className="relative inline-flex size-4 shrink-0 items-center justify-center">
      <input
        ref={ref}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        data-slot="checkbox"
        data-state={checked ? 'checked' : 'unchecked'}
        className="peer absolute inset-0 z-10 m-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
        {...props}
      />
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none flex size-4 items-center justify-center rounded-[4px] border border-input bg-background shadow-xs transition-colors duration-120',
          'peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground',
          'peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background',
          'peer-disabled:cursor-not-allowed peer-disabled:opacity-50',
          'motion-reduce:transition-none',
          className
        )}
      >
        <Check
          className={cn(
            'size-3 stroke-[3] transition-opacity duration-120 motion-reduce:transition-none',
            checked ? 'opacity-100' : 'opacity-0'
          )}
          aria-hidden="true"
        />
      </span>
    </span>
  )
);
Checkbox.displayName = 'Checkbox';

export { Checkbox };
