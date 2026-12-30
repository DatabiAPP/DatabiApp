'use client';

import { useState, type ReactNode } from 'react';
import { NotepadText, PanelTopClose, PanelTopOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton, SkeletonTransition } from '@/components/ui/skeleton';

interface ReportControlsToggleProps {
  controlsId: string;
  hidden: boolean;
  showText: string;
  hideText: string;
  onToggle: () => void;
  className?: string;
}

export function ReportControlsToggle({
  controlsId,
  hidden,
  showText,
  hideText,
  onToggle,
  className,
}: ReportControlsToggleProps) {
  return (
    <Button
      type="button"
      className={className}
      variant="ghost"
      size="sm"
      aria-controls={controlsId}
      aria-expanded={!hidden}
      onClick={onToggle}
    >
      {hidden
        ? <PanelTopOpen className="size-4" aria-hidden="true" />
        : <PanelTopClose className="size-4" aria-hidden="true" />}
      {hidden ? showText : hideText}
    </Button>
  );
}

interface ReportControlsProps {
  id: string;
  title?: string;
  titleLoading?: boolean;
  leadingContent?: ReactNode;
  trailingContent?: ReactNode;
  showText: string;
  hideText: string;
  hidden?: boolean;
  onHiddenChange?: (hidden: boolean) => void;
  hideHeader?: boolean;
  children: ReactNode;
}

export function ReportControls({
  id,
  title,
  titleLoading = false,
  leadingContent,
  trailingContent,
  showText,
  hideText,
  hidden: controlledHidden,
  onHiddenChange,
  hideHeader = false,
  children,
}: ReportControlsProps) {
  const [internalHidden, setInternalHidden] = useState(false);
  const hidden = controlledHidden ?? internalHidden;

  return (
    <>
      {!hideHeader && (
        <div className="report-screen-only flex min-w-0 shrink-0 flex-wrap items-center justify-between gap-3">
          {(title || titleLoading) && (
            <div className="flex min-w-0 items-center gap-2 text-sm font-medium" title={title}>
              <NotepadText className="size-4 shrink-0" aria-hidden="true" />
              <SkeletonTransition
                loading={titleLoading}
                skeleton={<Skeleton className="h-5 w-36" />}
                className="min-w-0"
              >
                <span className="block truncate">{title}</span>
              </SkeletonTransition>
            </div>
          )}
          {leadingContent && (
            <div className="flex min-w-0 flex-wrap items-center gap-4">
              {leadingContent}
            </div>
          )}
          <div className="ml-auto flex min-w-0 shrink-0 flex-wrap items-center justify-end gap-3">
            {trailingContent}
            <ReportControlsToggle
              controlsId={id}
              hidden={hidden}
              showText={showText}
              hideText={hideText}
              onToggle={() => {
                if (controlledHidden === undefined) setInternalHidden(!hidden);
                onHiddenChange?.(!hidden);
              }}
            />
          </div>
        </div>
      )}
      <div
        id={id}
        className="expandable-list-content report-viewer-controls shrink-0"
        data-state={hidden ? 'closed' : 'open'}
        aria-hidden={hidden}
        inert={hidden}
      >
        <div className="min-h-0 overflow-hidden">{children}</div>
      </div>
    </>
  );
}
