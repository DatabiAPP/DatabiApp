'use client';

/**
 * Canonical DATABI blueprint — Multi-step / form modal with Plantillas header standard,
 * Y-axis aligned sibling labels (h-5), full-height flex-1 body container, pinned ModalFooter,
 * and dirty-state Save gating via useHasChanges.
 */

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Database, Info, SquarePen, Table2 } from 'lucide-react';
import { useHasChanges } from '@/hooks/useHasChanges';
import ModalFooter from '@/components/appModals/ModalFooter';
import { ConfigurationSummaryGrid, type ConfigurationSummaryItem } from '@/components/appModals/ConfigurationSummaryGrid';
import { ActivityResourceLabel } from '@/components/logActivity/ActivityResourceLabel';
import ReportDialogContent from '@/components/reports/ReportDialogContent';
import { SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

interface ExampleStepsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dataSourceName: string;
  tableName: string;
  options: { value: string; label: string }[];
  initialOption?: string;
  initialValue?: string;
  summaryFields: ConfigurationSummaryItem[];
  onSubmit: (payload: { option: string; value: string }) => Promise<void>;
  labels: {
    title: string;
    step1Title: string;
    step2Title: string;
    optionLabel: string;
    optionPlaceholder: string;
    valueLabel: string;
    valuePlaceholder: string;
    valueTooltip: string;
    dataSourceTooltip: string;
    tableTooltip: string;
    cancel: string;
    save: string;
  };
}

export function ExampleStepsModal({
  open,
  onOpenChange,
  dataSourceName,
  tableName,
  options,
  initialOption = '',
  initialValue = '',
  summaryFields,
  onSubmit,
  labels,
}: ExampleStepsModalProps) {
  const [selectedOption, setSelectedOption] = useState(initialOption);
  const [inputValue, setInputValue] = useState(initialValue);
  const [saving, setSaving] = useState(false);

  const editableState = useMemo(
    () => ({ option: selectedOption, value: inputValue }),
    [selectedOption, inputValue]
  );
  const { hasChanges, setOriginal, resetOriginal } = useHasChanges(editableState);

  useEffect(() => {
    if (open) {
      setSelectedOption(initialOption);
      setInputValue(initialValue);
      setOriginal({ option: initialOption, value: initialValue });
    } else {
      resetOriginal();
    }
  }, [open, initialOption, initialValue, setOriginal, resetOriginal]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedOption || !hasChanges || saving) return;
    setSaving(true);
    try {
      await onSubmit({ option: selectedOption, value: inputValue });
      setOriginal(editableState);
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ReportDialogContent
        title={labels.title}
        icon={SquarePen}
        description={
          <ActivityResourceLabel
            contextOnly
            showContextValues
            icon={Table2}
            dataSourceIcon={Database}
            tableIcon={Table2}
            dataSource={dataSourceName}
            table={tableName}
            dataSourceTooltip={labels.dataSourceTooltip}
            tableTooltip={labels.tableTooltip}
          />
        }
        footer={
          <ModalFooter
            primaryType="submit"
            primaryForm="example-steps-form"
            primaryText={labels.save}
            secondaryText={labels.cancel}
            onSecondary={() => onOpenChange(false)}
            primaryDisabled={!selectedOption || !hasChanges || saving}
            primaryLoading={saving}
          />
        }
      >
        <form
          id="example-steps-form"
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col gap-4"
        >
          <section className="flex flex-col">
            <SubseccionTitleGroup title={labels.step1Title} ordinal={1} balancedSpacing />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-1.5">
                {/* Shared h-5 label wrapper keeps Select and Input Y-aligned beside tooltip icons */}
                <div className="flex h-5 items-center">
                  <Label htmlFor="example-option-select">{labels.optionLabel}</Label>
                </div>
                <Select value={selectedOption} onValueChange={setSelectedOption}>
                  <SelectTrigger id="example-option-select">
                    <SelectValue placeholder={labels.optionPlaceholder} />
                  </SelectTrigger>
                  <SelectContent>
                    {options.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex min-w-0 flex-col gap-1.5">
                <div className="flex h-5 items-center gap-1.5">
                  <Label htmlFor="example-value-input">{labels.valueLabel}</Label>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label={labels.valueTooltip}
                        className="rounded-sm p-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Info className="size-3.5" aria-hidden="true" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="max-w-xs">
                      {labels.valueTooltip}
                    </TooltipContent>
                  </Tooltip>
                </div>
                <Input
                  id="example-value-input"
                  placeholder={labels.valuePlaceholder}
                  value={inputValue}
                  onChange={(event) => setInputValue(event.target.value)}
                />
              </div>
            </div>
          </section>

          <section className="flex min-h-0 flex-1 flex-col border-t border-border pt-4">
            <SubseccionTitleGroup title={labels.step2Title} ordinal={2} balancedSpacing />
            {/* Final container stretches to fill remaining height down to ModalFooter */}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-lg border border-border p-4">
              <ConfigurationSummaryGrid fields={summaryFields} />
            </div>
          </section>
        </form>
      </ReportDialogContent>
    </Dialog>
  );
}
