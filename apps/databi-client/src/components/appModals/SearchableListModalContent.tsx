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
  descriptionAction?: ReactNode;
  search?: ComponentProps<typeof SearchInput>;
  hideSearchLabel?: boolean;
  filterHeader?: ReactNode;
  filters?: ReactNode;
  belowSearch?: ReactNode;
  footer?: ReactNode;
  adaptiveHeight?: boolean;
  onOpenAutoFocus?: ComponentProps<typeof DialogContent>['onOpenAutoFocus'];
  children: ReactNode;
}

export default function SearchableListModalContent({
  title,
  icon: Icon,
  description,
  descriptionAction,
  search,
  hideSearchLabel = false,
  filterHeader,
  filters,
  belowSearch,
  footer,
  adaptiveHeight = false,
  onOpenAutoFocus,
  children,
}: SearchableListModalContentProps) {
  return (
    <DialogContent
      tabIndex={-1}
      {...(description ? {} : { 'aria-describedby': undefined })}
      onOpenAutoFocus={event => {
        if (onOpenAutoFocus) {
          onOpenAutoFocus(event);
          return;
        }
        event.preventDefault();
        (event.currentTarget as HTMLElement | null)?.focus?.();
      }}
      className={`general-modal-container flex ${adaptiveHeight ? 'h-auto max-h-[90vh]' : 'h-[90vh] max-h-[90vh]'} w-[95vw] flex-col overflow-hidden bg-card sm:w-full sm:max-w-4xl`}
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
          Icon={Icon}
          description={description}
          descriptionAction={descriptionAction}
        />
      </DialogHeader>
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        {(filterHeader || search || filters) && (
          <div className="flex flex-col">
            {filterHeader}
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
          </div>
        )}
        {belowSearch}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain pr-1">{children}</div>
      </div>
      {footer && <div className="shrink-0">{footer}</div>}
    </DialogContent>
  );
}
