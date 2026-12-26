'use client';

import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { cn } from '@/lib/utils';

interface ReportDialogContentProps {
  title: string;
  description?: ReactNode;
  descriptionAction?: ReactNode;
  icon: LucideIcon;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  bodyClassName?: string;
}

export default function ReportDialogContent({
  title,
  description,
  descriptionAction,
  icon,
  children,
  footer,
  className,
  bodyClassName,
}: ReportDialogContentProps) {
  return (
    <DialogContent
      className={cn(
        'general-modal-container flex min-h-[60vh] max-h-[90vh] w-[95vw] flex-col overflow-hidden sm:w-full sm:max-w-4xl',
        className
      )}
      aria-describedby={undefined}
    >
      <DialogHeader className="shrink-0 [&>div>div]:h-auto [&_h2]:break-words">
        <DialogTitle className="sr-only">{title}</DialogTitle>
        <SeccionTitleGroup
          title={title}
          description={description}
          descriptionAction={descriptionAction}
          Icon={icon}
        />
      </DialogHeader>
      <div
        className={cn(
          'flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overflow-x-hidden overscroll-contain px-1 pb-1',
          bodyClassName
        )}
      >
        {children}
      </div>
      {footer && <div className="shrink-0">{footer}</div>}
    </DialogContent>
  );
}
