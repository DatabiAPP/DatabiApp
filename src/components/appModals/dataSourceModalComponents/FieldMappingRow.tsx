'use client';

import React from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Check, X } from 'lucide-react';
import type { TableMapping } from '@/store/mappingsSlice';
import type { getLocaleTexts } from '@/i18n';

type ModalUI = NonNullable<
  ReturnType<typeof getLocaleTexts>['pages']['dataSources']['modal']['ui']
>;

interface Props {
  mapping: TableMapping;
  showError?: boolean;
  readOnly?: boolean;
  onToggle: (fieldKey: string) => void;
  onAliasChange: (fieldKey: string, value: string) => void;
  ui: ModalUI;
}

function FieldMappingRow({
  mapping,
  showError,
  readOnly = false,
  onToggle,
  onAliasChange,
  ui,
}: Props) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-start sm:items-center pb-3 sm:pb-0 border-b sm:border-b-0 last:border-b-0">
      <div className={`space-y-1 sm:space-y-0 ${!mapping.enabled ? 'opacity-50' : ''}`}>
        <div className="flex items-center justify-between sm:block">
          <label className="title-cuaternary sm:hidden">{ui.originalFieldLabel}</label>
          {!readOnly && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onToggle(mapping.originalField)}
              className={`h-8 w-8 p-0 sm:hidden hover:bg-muted/10 ${
                mapping.enabled ? 'text-red-600' : 'text-muted-foreground'
              }`}
              aria-label={mapping.enabled ? ui.deactivateFieldLabel : ui.reactivateFieldLabel}
            >
              {mapping.enabled ? <X className="h-4 w-4" /> : <Check className="h-4 w-4" />}
            </Button>
          )}
        </div>
        <div className="h-9 flex items-center">
          <span className={`text-sm flex-1 ${!mapping.enabled ? 'text-muted-foreground' : ''}`}>
            {mapping.originalField}
          </span>
        </div>
      </div>

      <div className="space-y-1 sm:space-y-0">
        <label
          className={`title-cuaternary sm:hidden ${
            !mapping.enabled ? 'text-muted-foreground' : ''
          }`}
        >
          {ui.aliasLabel}
        </label>
        <Input
          value={mapping.alias}
          onChange={(e) => onAliasChange(mapping.originalField, e.target.value)}
          placeholder={ui.aliasPlaceholder}
          className={`h-9 ${!mapping.enabled ? 'pointer-events-none opacity-50 bg-muted/10' : ''} ${
            showError ? 'border-error-hint' : ''
          }`}
          disabled={!mapping.enabled}
          readOnly={!mapping.enabled}
          tabIndex={mapping.enabled ? 0 : -1}
          aria-disabled={!mapping.enabled}
          aria-invalid={showError ? 'true' : undefined}
        />
      </div>

      <div className="flex sm:block justify-end">
        {!readOnly && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onToggle(mapping.originalField)}
            className={`hidden sm:flex h-9 w-9 p-0 hover:bg-muted/10 ${
              mapping.enabled ? 'text-red-600' : 'text-muted-foreground'
            }`}
            aria-label={mapping.enabled ? ui.deactivateFieldLabel : ui.reactivateFieldLabel}
          >
            {mapping.enabled ? <X className="h-4 w-4" /> : <Check className="h-4 w-4" />}
          </Button>
        )}
      </div>
    </div>
  );
}

export default React.memo(FieldMappingRow);
