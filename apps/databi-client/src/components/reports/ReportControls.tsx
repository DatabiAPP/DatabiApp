'use client';

import { useState, type ReactNode } from 'react';
import { NotepadText, PanelTopClose, PanelTopOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface ReportControlsProps {
  id: string;
  title?: string;
  showText: string;
  hideText: string;
  children: ReactNode;
}

export function ReportControls({ id, title, showText, hideText, children }: ReportControlsProps) {
  const [hidden, setHidden] = useState(false);

  return (
    <>
      <div className="report-screen-only flex min-w-0 shrink-0 items-center justify-between gap-3">
        {title && (
          <p className="flex min-w-0 items-center gap-2 text-sm font-medium" title={title}>
            <NotepadText className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{title}</span>
          </p>
        )}
        <Button
          className="ml-auto"
          variant="ghost"
          size="sm"
          aria-controls={id}
          aria-expanded={!hidden}
          onClick={() => setHidden((current) => !current)}
        >
          {hidden
            ? <PanelTopOpen className="size-4" aria-hidden="true" />
            : <PanelTopClose className="size-4" aria-hidden="true" />}
          {hidden ? showText : hideText}
        </Button>
      </div>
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
