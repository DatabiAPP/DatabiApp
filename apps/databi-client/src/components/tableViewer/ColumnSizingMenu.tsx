'use client';

import { Columns3, Pin, PinOff } from 'lucide-react';
import { DropdownMenuItem, DropdownMenuLabel } from '@/components/ui/dropdown-menu';
import { getLocaleTexts } from '@/i18n';
import { useColumnSizing } from './DataViewerContext';

interface ColumnSizingMenuProps {
  disabled?: boolean;
  showLabel?: boolean;
  showActionColumnControl?: boolean;
  labels: Pick<ReturnType<typeof getLocaleTexts>['common'], 'viewerMenu' | 'columnSizing'>;
}

export function ColumnSizingMenu({
  disabled,
  labels,
  showLabel = true,
  showActionColumnControl = false,
}: ColumnSizingMenuProps) {
  const columnSizing = useColumnSizing();
  if (!columnSizing) return null;
  const { fitted, onFittedChange, stickyActionColumn, onStickyActionColumnChange } = columnSizing;
  const stickyActionLabels = getLocaleTexts().common.stickyActionColumn;

  return (
    <>
      {showLabel ? <DropdownMenuLabel>{labels.viewerMenu}</DropdownMenuLabel> : null}
      <DropdownMenuItem disabled={disabled} onSelect={(event) => {
        event.preventDefault();
        onFittedChange(!fitted);
      }}>
        <Columns3 className="size-4 stroke-[1.5]" />
        {fitted ? labels.columnSizing.release : labels.columnSizing.fit}
      </DropdownMenuItem>
      {showActionColumnControl ? (
        <DropdownMenuItem disabled={disabled} onSelect={(event) => {
          event.preventDefault();
          onStickyActionColumnChange(!stickyActionColumn);
        }}>
          {stickyActionColumn
            ? <PinOff className="size-4 stroke-[1.5]" />
            : <Pin className="size-4 stroke-[1.5]" />}
          {stickyActionColumn ? stickyActionLabels.release : stickyActionLabels.pin}
        </DropdownMenuItem>
      ) : null}
    </>
  );
}
