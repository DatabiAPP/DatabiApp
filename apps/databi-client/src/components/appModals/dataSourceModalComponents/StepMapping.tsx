'use client';

import React from 'react';
import StepWrapper from '../StepWrapper';
import { getLocaleTexts } from '@/i18n';
import { SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import FieldMappingRow from './FieldMappingRow';

import type { TableMapping } from '@/store/mappingsSlice';
import { validateTableMappings } from '@/app/validators/mappingValidation';

interface TableItem {
  key: string;
  label: string;
}

interface Props {
  isActive?: boolean;
  readOnly?: boolean;
  selectedTableForMapping: string;
  setSelectedTableForMapping: (v: string) => void;
  selectedTables: string[];
  tables: TableItem[];
  fieldMappings: TableMapping[];
  handleDeselectFieldMapping: (fieldKey: string) => void;
  handleFieldMappingChange: (fieldKey: string, field: 'alias', value: string) => void;
}

const StepMapping = ({
  isActive = true,
  readOnly = false,
  selectedTableForMapping,
  setSelectedTableForMapping,
  selectedTables,
  tables,
  fieldMappings,
  handleDeselectFieldMapping,
  handleFieldMappingChange,
}: Props) => {
  const mappingError = React.useMemo(() => {
    if (!selectedTableForMapping) return null;
    return validateTableMappings(fieldMappings || []);
  }, [fieldMappings, selectedTableForMapping]);

  const onToggle = React.useCallback(
    (fieldKey: string) => handleDeselectFieldMapping(fieldKey),
    [handleDeselectFieldMapping]
  );

  const onAliasChange = React.useCallback(
    (fieldKey: string, value: string) => handleFieldMappingChange(fieldKey, 'alias', value),
    [handleFieldMappingChange]
  );
  const locale = getLocaleTexts();
  const ui = locale.pages.dataSources.modal.ui;

  return (
    <StepWrapper active={isActive}>
      <SubseccionTitleGroup
        title={ui.mappingTitle}
        description={ui.mappingDescription}
        ordinal={3}
      />

      <div className="space-y-2">
        <Label className="title-tertiary">{ui.selectTableLabel}</Label>
        <Select
          value={selectedTableForMapping}
          onValueChange={setSelectedTableForMapping}
          disabled={selectedTables.length === 0}
        >
          <SelectTrigger className="h-9 !w-full">
            <SelectValue
              placeholder={
                selectedTables.length === 0
                  ? ui.selectTableDisabledPlaceholder
                  : ui.selectPlaceholder
              }
            />
          </SelectTrigger>
          <SelectContent>
            {selectedTables.map((tableKey) => {
              const table = tables.find((t) => t.key === tableKey);
              return (
                <SelectItem key={tableKey} value={tableKey}>
                  {table?.label ?? tableKey}
                </SelectItem>
              );
            })}
          </SelectContent>
        </Select>
      </div>

      {selectedTableForMapping && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label className="title-tertiary">{ui.mappingTitle}</Label>
          </div>

          {fieldMappings.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-6 border rounded-md bg-muted/30">
              {ui.noMappings}
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="hidden sm:grid grid-cols-[1fr_1fr_auto] gap-3 pb-2 border-b">
                <Label className="title-cuaternary">{ui.originalFieldLabel}</Label>
                <Label className="title-cuaternary">{ui.aliasLabel}</Label>
                <div className="w-9"></div>
              </div>

              {fieldMappings
                .filter((mapping) => !readOnly || mapping.enabled !== false)
                .map((mapping, idx) => (
                  <FieldMappingRow
                    key={mapping.originalField}
                    mapping={mapping}
                    showError={Boolean(mappingError?.indices?.includes(idx))}
                    readOnly={readOnly}
                    onToggle={onToggle}
                    onAliasChange={onAliasChange}
                    ui={ui}
                  />
                ))}

              {mappingError && <p className="hint-error-text">{mappingError.message}</p>}
            </div>
          )}
        </div>
      )}
    </StepWrapper>
  );
};

export default StepMapping;
