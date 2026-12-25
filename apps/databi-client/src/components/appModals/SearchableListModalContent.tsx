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
  hideSearchLabel?: boolean;
  filters?: ReactNode;
  belowSearch?: ReactNode;
  footer?: ReactNode;
  adaptiveHeight?: boolean;
  children: ReactNode;
}

export default function SearchableListModalContent({
  title,
  icon: Icon,
  description,
  search,
  hideSearchLabel = false,
  filters,
  belowSearch,
  footer,
  adaptiveHeight = false,
  children,
}: SearchableListModalContentProps) {
  return (
    <DialogContent
      {...(description ? {} : { 'aria-describedby': undefined })}
      className={`general-modal-container flex ${adaptiveHeight ? 'h-auto max-h-[90vh]' : 'h-[90vh] max-h-[90vh]'} w-[95vw] flex-col overflow-hidden sm:w-full sm:max-w-4xl`}
    >
      <DialogHeader className="shrink-0 [&>div>div]:h-auto [&_h2]:break-words">
        <DialogTitle className="sr-only">{title}</DialogTitle>
        {description ? (
          <DialogDescription className="sr-only">{description}</DialogDescription>
        ) : null}
        <SeccionTitleGroup title={title} Icon={Icon} description={description} />
      </DialogHeader>
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        {(search || filters) && (
          <div className={hideSearchLabel ? 'flex items-center gap-2' : 'flex flex-col gap-3 sm:flex-row sm:items-end'}>
            {search && (
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                {!hideSearchLabel && <Label htmlFor={search.id}>{search.ariaLabel}</Label>}
                <SearchInput {...search} />
              </div>
            )}
            {filters}
          </div>
        )}
        {belowSearch}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain pr-1">{children}</div>
      </div>
      {footer && <div className="shrink-0">{footer}</div>}
    </DialogContent>
  );
}
