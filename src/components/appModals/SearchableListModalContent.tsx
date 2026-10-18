'use client';

import type { ComponentProps, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { SearchInput } from '@/components/searchInput';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';

interface SearchableListModalContentProps {
  title: string;
  icon: LucideIcon;
  description?: ReactNode;
  search?: ComponentProps<typeof SearchInput>;
  filters?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}

export default function SearchableListModalContent({
  title,
  icon: Icon,
  description,
  search,
  filters,
  footer,
  children,
}: SearchableListModalContentProps) {
  return (
    <DialogContent {...(description ? {} : { 'aria-describedby': undefined })} className="general-modal-container flex h-[90vh] max-h-[90vh] w-[95vw] max-w-4xl flex-col overflow-hidden sm:w-full">
      <DialogHeader className="shrink-0 [&>div>div]:h-auto [&_h2]:break-words">
        <DialogTitle className="sr-only">{title}</DialogTitle>
        <SeccionTitleGroup
          title={title}
          Icon={Icon}
          description={description ? (
            <DialogDescription asChild className="text-base">
              <span>{description}</span>
            </DialogDescription>
          ) : undefined}
        />
      </DialogHeader>
      <div className="flex min-h-0 flex-1 flex-col gap-4">
        {(search || filters) && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            {search && (
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <Label htmlFor={search.id}>{search.ariaLabel}</Label>
                <SearchInput {...search} />
              </div>
            )}
            {filters}
          </div>
        )}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">{children}</div>
      </div>
      {footer && <div className="shrink-0">{footer}</div>}
    </DialogContent>
  );
}
