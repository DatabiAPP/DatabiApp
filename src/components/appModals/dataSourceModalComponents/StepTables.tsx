'use client';

import React, { useMemo } from 'react';
import StepWrapper from '../StepWrapper';
import { SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import TableSelectButton from './TableSelectButton';
import { getLocaleTexts } from '@/i18n';
import { validateTableSelection } from '@/app/validators/tableSelectionValidation';

interface TableItem {
  key: string;
  label: string;
}

interface Props {
  isActive?: boolean;
  readOnly?: boolean;
  tables: TableItem[];
  selectedTables: string[];
  handleTableToggle: (tableKey: string) => void;
}

const StepTables = ({
  isActive = true,
  readOnly = false,
  tables,
  selectedTables,
  handleTableToggle,
}: Props) => {
  const locale = getLocaleTexts();
  const ui = locale.pages.dataSources.modal.ui;

  const validationError = useMemo(
    () => validateTableSelection(selectedTables, tables.length > 0),
    [selectedTables, tables.length]
  );

  return (
    <StepWrapper active={isActive}>
      <SubseccionTitleGroup title={ui.tablesTitle} description={ui.tablesDescription} ordinal={2} />

      <div className="space-y-2">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {tables.map((table) => (
            <TableSelectButton
              key={table.key}
              tableKey={table.key}
              label={table.label}
              isSelected={selectedTables.includes(table.key)}
              onToggle={handleTableToggle}
              readOnly={readOnly}
            />
          ))}
        </div>

        {validationError && <p className="hint-error-text">{validationError.message}</p>}
      </div>
    </StepWrapper>
  );
};

export default StepTables;
