'use client';

import type { ReactNode } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface Props {
  variant: 'success' | 'error';
  closeLabel: string;
  onDismiss: () => void;
  children: ReactNode;
  className?: string;
}

export default function DismissibleNotice({
  variant,
  closeLabel,
  onDismiss,
  children,
  className,
}: Props) {
  const isSuccess = variant === 'success';
  const Icon = isSuccess ? CheckCircle2 : AlertCircle;

  return (
    <div
      role={isSuccess ? 'status' : 'alert'}
      className={cn(
        'flex items-start gap-3 rounded-md border p-3 text-sm',
        isSuccess
          ? 'border-green-200 bg-green-50 text-green-900 dark:border-green-900 dark:bg-green-950/30 dark:text-green-100'
          : 'border-destructive/30 bg-destructive/5 text-destructive',
        className
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">{children}</div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="-mr-1 -mt-1 size-7 shrink-0"
        aria-label={closeLabel}
        onClick={onDismiss}
      >
        <X aria-hidden="true" />
      </Button>
    </div>
  );
}
