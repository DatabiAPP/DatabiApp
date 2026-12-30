'use client';

import { useEffect, useState } from 'react';
import { Columns3 } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import SearchableListModalContent from '@/components/appModals/SearchableListModalContent';
import ModalFooter from '@/components/appModals/ModalFooter';
import { applyColumnOrder } from './columnLayout';
import {
  ColumnSelectionChecklist,
  type SelectionOption,
} from './ColumnSelectionChecklist';

interface ColumnVisibilityModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  options: SelectionOption[];
  selectedValues: string[];
  onApply: (selectedValues: string[], columnOrder?: string[]) => void;
  onReset?: () => void;
  columnOrder?: readonly string[];
  defaultValues?: readonly string[];
  labels: {
    title: string;
    description: string;
    searchLabel: string;
    searchPlaceholder: string;
    noSearchResults: string;
    clearSearch: string;
    selectAll: string;
    clear: string;
    close: string;
    apply: string;
    reset: string;
    loading: string;
    moveUp?: (label: string) => string;
    moveDown?: (label: string) => string;
    drag?: (label: string) => string;
    moved?: (label: string, position: number) => string;
    hidden?: string;
  };
  loading?: boolean;
}

export function ColumnVisibilityModal({
  open,
  onOpenChange,
  options,
  selectedValues,
  onApply,
  onReset,
  columnOrder,
  defaultValues,
  labels,
  loading = false,
}: ColumnVisibilityModalProps) {
  const [draftValues, setDraftValues] = useState(selectedValues);
  const [draftOrder, setDraftOrder] = useState<readonly string[]>([]);
  const [restoreDefaults, setRestoreDefaults] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDraftValues(selectedValues);
    setDraftOrder(columnOrder ?? []);
    setRestoreDefaults(false);
  }, [open, selectedValues, columnOrder]);
  const orderedOptions = columnOrder ? applyColumnOrder(options, option => option.value, draftOrder) : options;
  const moveColumn = (value: string, targetIndex: number) => {
    const next = orderedOptions.map(option => option.value);
    const index = next.indexOf(value);
    if (index < 0 || targetIndex < 0 || targetIndex >= next.length || index === targetIndex) return;
    next.splice(index, 1);
    next.splice(targetIndex, 0, value);
    setDraftOrder(next);
    setRestoreDefaults(false);
  };

  const handleApply = () => {
    if (restoreDefaults) onReset?.();
    else onApply(draftValues, columnOrder ? orderedOptions.map(option => option.value) : undefined);
    onOpenChange(false);
  };

  const handleReset = () => {
    setDraftValues(defaultValues ? [...defaultValues] : options.map(option => option.value));
    setDraftOrder([]);
    if (columnOrder) setRestoreDefaults(true);
    else onReset?.();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <SearchableListModalContent
        title={labels.title}
        icon={Columns3}
        description={labels.description}
        footer={
          <ModalFooter
            primaryText={labels.apply}
            secondaryText={labels.close}
            onPrimary={handleApply}
            onSecondary={() => onOpenChange(false)}
            primaryDisabled={loading || draftValues.length === 0}
            extraButton={
              onReset
                ? {
                    text: labels.reset,
                    onClick: handleReset,
                    disabled: loading || options.length === 0,
                  }
                : undefined
            }
          />
        }
      >
        <ColumnSelectionChecklist
          options={orderedOptions}
          selectedValues={draftValues}
          onSelectionChange={(values) => {
            setDraftValues(values);
            setRestoreDefaults(false);
          }}
          reorder={columnOrder && labels.moveUp && labels.moveDown && labels.drag && labels.moved && labels.hidden ? {
            moveUpLabel: labels.moveUp,
            moveDownLabel: labels.moveDown,
            dragLabel: labels.drag,
            movedLabel: labels.moved,
            hiddenLabel: labels.hidden,
            onMove: (value, offset) => moveColumn(value, orderedOptions.findIndex(option => option.value === value) + offset),
            onDrop: (value, target) => moveColumn(value, orderedOptions.findIndex(option => option.value === target)),
          } : undefined}
          selectAllLabel={labels.selectAll}
          clearLabel={labels.clear}
          ariaLabel={labels.title}
          loadingLabel={labels.loading}
          maxColumns={3}
          fillHeight
          loading={loading}
          minimumSelectionCount={1}
          searchLabel={labels.searchLabel}
          searchPlaceholder={labels.searchPlaceholder}
          noSearchResultsLabel={labels.noSearchResults}
          clearSearchLabel={labels.clearSearch}
        />
      </SearchableListModalContent>
    </Dialog>
  );
}
