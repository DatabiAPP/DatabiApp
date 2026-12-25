import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface DetailFieldProps {
  label: ReactNode;
  value: ReactNode;
  valueClassName?: string;
}

export default function DetailField({ label, value, valueClassName }: DetailFieldProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">{label}</p>
      <div className={cn('break-words text-sm font-normal', valueClassName)}>{value}</div>
    </div>
  );
}
