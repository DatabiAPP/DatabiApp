'use client';

import React from 'react';
import StepWrapper from '../StepWrapper';
import { SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { Button } from '@/components/ui/button';

interface TableItem {
  key: string;
  label: string;
}

interface Props {
  isActive?: boolean;
  tables: TableItem[];
  selectedTables: string[];
  handleTableToggle: (tableKey: string) => void;
  tableSelectionError?: string | null;
}

const StepTables = ({
  isActive = true,
  tables,
  selectedTables,
  handleTableToggle,
  tableSelectionError,
}: Props) => {
  const [internalTableSelectionError, setInternalTableSelectionError] = React.useState<
    string | null
  >(null);

  React.useEffect(() => {
    if (tables.length > 0 && selectedTables.length === 0) {
      setInternalTableSelectionError('Debe seleccionar al menos una tabla para continuar');
    } else {
      setInternalTableSelectionError(null);
    }
  }, [tables, selectedTables]);
  return (
    <StepWrapper active={isActive}>
      <SubseccionTitleGroup
        title="Selección de Tablas a Cargar"
        description="Seleccione las tablas que desea sincronizar desde su base de datos"
        ordinal={2}
      />

      <div className="space-y-2">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {tables.map((table) => {
            const isSelected = selectedTables.includes(table.key);
            return (
              <Button
                key={table.key}
                type="button"
                variant="outline"
                onClick={() => handleTableToggle(table.key)}
                className={`cursor-pointer justify-start gap-2 h-auto py-2 bg-white hover:bg-[#4e6181]/10 hover:border-[#4e6181]/30 font-normal text-sm ${
                  isSelected ? 'border-[#4e6181]' : ''
                }`}
              >
                <div className="w-5 h-5 flex-shrink-0 flex items-center justify-center">
                  <div
                    className={`w-4 h-4 flex items-center justify-center transition-all ${
                      isSelected
                        ? 'bg-[#4e6181] border-2 border-[#4e6181] text-white'
                        : 'border-2 border-gray-300 bg-white'
                    } rounded-sm`}
                  ></div>
                </div>
                <span className="text-left flex-1">{table.label}</span>
              </Button>
            );
          })}
        </div>

        {(tableSelectionError || internalTableSelectionError) && (
          <p className="text-xs mt-1" style={{ color: 'var(--color-error)' }}>
            {tableSelectionError || internalTableSelectionError}
          </p>
        )}
      </div>
    </StepWrapper>
  );
};

export default StepTables;
