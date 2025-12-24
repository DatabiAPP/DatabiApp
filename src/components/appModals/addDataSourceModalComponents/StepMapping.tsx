'use client';

import React from 'react';
import StepWrapper from '../StepWrapper';
import { SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Check, X } from 'lucide-react';

interface TableItem {
  key: string;
  label: string;
}

import type { TableMapping } from '@/store/externalTablesMappingStore/mappingsReducer';
import { validateTableMappings } from '@/app/validators/mappingValidation';

interface Props {
  isActive?: boolean;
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
  selectedTableForMapping,
  setSelectedTableForMapping,
  selectedTables,
  tables,
  fieldMappings,
  handleDeselectFieldMapping,
  handleFieldMappingChange,
}: Props) => {
  // Compute a single, global mapping error memoized for render.
  // Using useMemo avoids an extra render caused by useState/useEffect.
  const mappingError = React.useMemo(() => {
    if (!selectedTableForMapping) return null;
    return validateTableMappings(fieldMappings || []);
  }, [fieldMappings, selectedTableForMapping]);
  return (
    <StepWrapper active={isActive}>
      <SubseccionTitleGroup
        title="Mapeo de Campos"
        description="Personalice los nombres de los campos según sus necesidades"
        ordinal={3}
      />

      <div className="space-y-2">
        <Label className="title-tertiary">Seleccionar Tabla</Label>
        <Select
          value={selectedTableForMapping}
          onValueChange={setSelectedTableForMapping}
          disabled={selectedTables.length === 0}
        >
          <SelectTrigger className="h-9 !w-full cursor-pointer">
            <SelectValue
              placeholder={
                selectedTables.length === 0
                  ? 'Primero seleccione tablas en la sección anterior'
                  : 'Seleccionar tabla...'
              }
            />
          </SelectTrigger>
          <SelectContent>
            {selectedTables.map((tableKey) => {
              const table = tables.find((t) => t.key === tableKey);
              return (
                <SelectItem key={tableKey} value={tableKey}>
                  {table?.label}
                </SelectItem>
              );
            })}
          </SelectContent>
        </Select>

        {selectedTableForMapping && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <Label className="title-tertiary">Mapeos de Campos</Label>
            </div>

            {fieldMappings.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6 border rounded-md bg-muted/30">
                No hay mapeos configurados. Haga clic en "Agregar Mapeo" para comenzar.
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="hidden sm:grid grid-cols-[1fr_1fr_auto] gap-3 pb-2 border-b">
                  <Label className="text-sm font-normal italic">Campo Original</Label>
                  <Label className="text-sm font-normal italic">Alias</Label>
                  <div className="w-9"></div>
                </div>

                {fieldMappings.map((mapping) => (
                  <div
                    key={mapping.originalField}
                    className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-start sm:items-center pb-3 sm:pb-0 border-b sm:border-b-0 last:border-b-0"
                  >
                    <div
                      className={`space-y-1 sm:space-y-0 ${!mapping.enabled ? 'opacity-60' : ''}`}
                    >
                      <div className="flex items-center justify-between sm:block">
                        <Label className="text-sm font-normal sm:hidden italic">
                          Campo Original
                        </Label>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeselectFieldMapping(mapping.originalField)}
                          className={`h-8 w-8 p-0 sm:hidden hover:bg-muted/10 ${
                            mapping.enabled ? 'text-red-600' : 'text-muted-foreground'
                          }`}
                          aria-label={mapping.enabled ? 'Desactivar campo' : 'Reactivar campo'}
                        >
                          {mapping.enabled ? (
                            <X className="h-4 w-4" />
                          ) : (
                            <Check className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                      <div className="h-9 flex items-center">
                        <span
                          className={`text-sm flex-1 ${
                            !mapping.enabled ? 'text-muted-foreground' : ''
                          }`}
                        >
                          {mapping.originalField}
                        </span>
                      </div>
                    </div>
                    <div className="space-y-1 sm:space-y-0">
                      <Label
                        className={`text-sm font-normal sm:hidden italic ${
                          !mapping.enabled ? 'text-muted-foreground' : ''
                        }`}
                      >
                        Alias
                      </Label>
                      <Input
                        value={mapping.alias}
                        onChange={(e) =>
                          handleFieldMappingChange(mapping.originalField, 'alias', e.target.value)
                        }
                        placeholder="Nombre a mostrar..."
                        className={`h-9 ${
                          !mapping.enabled ? 'pointer-events-none opacity-60 bg-muted/10' : ''
                        }`}
                        disabled={!mapping.enabled}
                        readOnly={!mapping.enabled}
                        tabIndex={mapping.enabled ? 0 : -1}
                        aria-disabled={!mapping.enabled}
                      />
                    </div>
                    <div className="flex sm:block justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeselectFieldMapping(mapping.originalField)}
                        className={`hidden sm:flex h-9 w-9 p-0 hover:bg-muted/10 ${
                          mapping.enabled ? 'text-red-600' : 'text-muted-foreground'
                        }`}
                        aria-label={mapping.enabled ? 'Desactivar campo' : 'Reactivar campo'}
                      >
                        {mapping.enabled ? (
                          <X className="h-4 w-4" />
                        ) : (
                          <Check className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  </div>
                ))}

                {mappingError && (
                  <p className="text-xs mt-1" style={{ color: 'var(--color-error)' }}>
                    {mappingError}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </StepWrapper>
  );
};

export default StepMapping;
