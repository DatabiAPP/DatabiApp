import type { ReactNode } from 'react';

import { EmptyState } from '@/components/emptyState';
import { cn } from '@/lib/utils';

interface TableStateProps {
  text: string;
  icon: ReactNode;
  className?: string;
}

export function TableState({ text, icon, className }: TableStateProps) {
  return (
    <div className={cn('flex h-full items-center justify-center p-8', className)}>
      <EmptyState icon={icon} text={text} />
    </div>
  );
}
