'use client';

import type { ComponentProps, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { cn } from '@/lib/utils';

export interface StandardModalContentProps {
  title: string;
  description?: ReactNode;
  descriptionAction?: ReactNode;
  icon: LucideIcon;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  bodyClassName?: string;
  onOpenAutoFocus?: ComponentProps<typeof DialogContent>['onOpenAutoFocus'];
  onCloseAutoFocus?: ComponentProps<typeof DialogContent>['onCloseAutoFocus'];
}

export default function StandardModalContent({
  title,
  description,
  descriptionAction,
  icon,
  children,
  footer,
  className,
  bodyClassName,
  onOpenAutoFocus,
  onCloseAutoFocus,
}: StandardModalContentProps) {
  return (
    <DialogContent
      tabIndex={-1}
      className={cn(
        'general-modal-container flex min-h-[60vh] max-h-[90vh] w-[95vw] flex-col overflow-hidden bg-card sm:w-full sm:max-w-4xl',
        className
      )}
      onOpenAutoFocus={event => {
        if (onOpenAutoFocus) {
          onOpenAutoFocus(event);
          return;
        }
        event.preventDefault();
        (event.currentTarget as HTMLElement | null)?.focus?.();
      }}
      onCloseAutoFocus={onCloseAutoFocus}
      {...(description ? {} : { 'aria-describedby': undefined })}
    >
      <DialogHeader className="shrink-0 [&>div>div]:h-auto [&_h2]:break-words">
        <DialogTitle className="sr-only">{title}</DialogTitle>
        {description ? (
          <DialogDescription asChild className="sr-only">
            <div>{description}</div>
          </DialogDescription>
        ) : null}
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
