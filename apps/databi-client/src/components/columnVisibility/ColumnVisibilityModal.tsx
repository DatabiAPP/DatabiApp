'use client';

import { useEffect, useState } from 'react';
import { Columns3 } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import SearchableListModalContent from '@/components/appModals/SearchableListModalContent';
import ModalFooter from '@/components/appModals/ModalFooter';
import {
  ColumnSelectionChecklist,
  type SelectionOption,
} from './ColumnSelectionChecklist';

interface ColumnVisibilityModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  options: SelectionOption[];
  selectedValues: string[];
  onApply: (selectedValues: string[]) => void;
  onReset?: () => void;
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
  labels,
  loading = false,
}: ColumnVisibilityModalProps) {
  const [draftValues, setDraftValues] = useState(selectedValues);

  useEffect(() => {
    if (open) setDraftValues(selectedValues);
  }, [open, selectedValues]);

  const handleApply = () => {
    onApply(draftValues);
    onOpenChange(false);
  };

  const handleReset = () => {
    setDraftValues(options.map(option => option.value));
    onReset?.();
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
          options={options}
          selectedValues={draftValues}
          onSelectionChange={setDraftValues}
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
