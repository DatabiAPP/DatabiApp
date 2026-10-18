'use client';

import { Columns3 } from 'lucide-react';
import { DropdownMenuItem, DropdownMenuLabel } from '@/components/ui/dropdown-menu';
import type { getLocaleTexts } from '@/i18n';
import { useColumnSizing } from './DataViewerContext';

interface ColumnSizingMenuProps {
  disabled?: boolean;
  labels: Pick<ReturnType<typeof getLocaleTexts>['common'], 'viewerMenu' | 'columnSizing'>;
}

export function ColumnSizingMenu({ disabled, labels }: ColumnSizingMenuProps) {
  const columnSizing = useColumnSizing();
  if (!columnSizing) return null;
  const { fitted, onFittedChange } = columnSizing;

  return (
    <>
      <DropdownMenuLabel>{labels.viewerMenu}</DropdownMenuLabel>
      <DropdownMenuItem disabled={disabled} onSelect={() => onFittedChange(!fitted)}>
        <Columns3 className="size-4 stroke-[1.5]" />
        {fitted ? labels.columnSizing.release : labels.columnSizing.fit}
      </DropdownMenuItem>
    </>
  );
}
