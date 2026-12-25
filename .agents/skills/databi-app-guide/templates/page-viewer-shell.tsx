'use client';

/**
 * Canonical DATABI blueprint — Viewer page shell with continuous auto-selection load
 * (no intermediate empty flashes), exact StatItem skeletons, Card flex-1,
 * unified Visor -> Columnas y filas menu, and mobile FAB bottom padding (pb-20 md:pb-4).
 */

import { Columns3, List, ListChecks, ListPlus, RefreshCw } from 'lucide-react';
import { ReportControls } from '@/components/reports/ReportControls';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { StatItem } from '@/components/statItem';
import { ColumnSizingMenu } from '@/components/tableViewer/ColumnSizingMenu';
import { ActionButton } from '@/components/ui/action-button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton, SkeletonTransition } from '@/components/ui/skeleton';

function ViewerStatsSkeleton() {
  return (
    <>
      <StatItem inline icon={ListChecks}>
        <Skeleton className="my-0.5 h-3 w-9" aria-hidden="true" />
      </StatItem>
      <StatItem inline icon={RefreshCw}>
        <Skeleton className="my-0.5 h-3 w-16" aria-hidden="true" />
      </StatItem>
    </>
  );
}

interface ExampleViewerPageShellProps {
  title: string;
  loadingMeta: boolean;
  totalItems: number;
  lastSyncLabel?: string;
  onOpenColumns: () => void;
  controls: React.ReactNode;
  viewer: React.ReactNode;
  labels: {
    moreActions: string;
    viewerMenu: string;
    columnsAndRowsMenu: string;
    visibleColumns: string;
    showControls: string;
    hideControls: string;
    recordsTooltip: string;
    lastSyncTooltip: string;
  };
}

export function ExampleViewerPageShell({
  title,
  loadingMeta,
  totalItems,
  lastSyncLabel,
  onOpenColumns,
  controls,
  viewer,
  labels,
}: ExampleViewerPageShellProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 p-4 pb-20 md:pb-4">
      <SeccionTitleGroup
        title={title}
        Icon={List}
        action={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <ActionButton
                responsive
                variant="primary"
                icon={<ListPlus />}
                aria-label={labels.moreActions}
              >
                {labels.moreActions}
              </ActionButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>{labels.viewerMenu}</DropdownMenuLabel>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <Columns3 className="size-4 stroke-[1.5]" aria-hidden="true" />
                  {labels.columnsAndRowsMenu}
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuItem onSelect={onOpenColumns}>
                    <Columns3 className="size-4 stroke-[1.5]" aria-hidden="true" />
                    {labels.visibleColumns}
                  </DropdownMenuItem>
                  <ColumnSizingMenu />
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />

      <Card className="relative flex min-h-0 w-full min-w-0 max-w-full flex-1 flex-col gap-4 overflow-hidden p-4">
        <ReportControls
          id="example-viewer-controls"
          showText={labels.showControls}
          hideText={labels.hideControls}
          leadingContent={
            <SkeletonTransition
              loading={loadingMeta}
              className="flex flex-wrap items-center gap-4"
              skeleton={<ViewerStatsSkeleton />}
            >
              {totalItems > 0 && (
                <StatItem icon={ListChecks} iconTooltip={labels.recordsTooltip}>
                  {totalItems}
                </StatItem>
              )}
              {lastSyncLabel && (
                <StatItem icon={RefreshCw} iconTooltip={labels.lastSyncTooltip}>
                  {lastSyncLabel}
                </StatItem>
              )}
            </SkeletonTransition>
          }
        >
          {controls}
        </ReportControls>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">{viewer}</div>
      </Card>
    </div>
  );
}
