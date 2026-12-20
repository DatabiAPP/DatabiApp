'use client';

import React, { useCallback } from 'react';
import StepWrapper from '@/components/appModals/StepWrapper';
import { SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { EmptyState } from '@/components/emptyState';
import { getLocaleTexts } from '@/i18n';
import { useAppSelector } from '@/hooks/useStore';
import { selectNormalizedDataSources } from '@/store/dataSourceSlice';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Database } from 'lucide-react';
import { getTableAliasForSource } from '@/i18n/sourceAliases';

interface Props {
  isActive?: boolean;
  dataSourceId: string;
  tableName: string;
  onDataSourceChange: (id: string) => void;
  onTableChange: (name: string) => void;
  readOnly?: boolean;
}

const StepDataAndTable = ({
  isActive = true,
  dataSourceId,
  tableName,
  onDataSourceChange,
  onTableChange,
  readOnly = false,
}: Props) => {
  const locale = getLocaleTexts();
  const ui = locale.pages.parameters.modal.ui;
  const dataSources = useAppSelector(selectNormalizedDataSources);

  const selectedDb = dataSources.find((ds) => ds.id === dataSourceId);
  const tables = selectedDb?.tables ?? [];

  const handleDbChange = useCallback(
    (id: string) => {
      onDataSourceChange(id);
      onTableChange(''); // Resetear tabla al cambiar fuente
    },
    [onDataSourceChange, onTableChange]
  );

  return (
    <StepWrapper active={isActive}>
      <SubseccionTitleGroup title={ui.sourceTitle} description={ui.sourceDescription} ordinal={1} />

      {dataSources.length === 0 ? (
        <EmptyState text={locale.pages.dataSources.noExternalSources} icon={<Database />} />
      ) : (
        <div className="flex flex-col sm:flex-row gap-4">
          {/* Selector de fuente de datos */}
          <div className="flex-1">
            <Select value={dataSourceId} onValueChange={handleDbChange} disabled={readOnly}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder={ui.dbPlaceholder} />
              </SelectTrigger>
              <SelectContent>
                {dataSources.map((ds) => (
                  <SelectItem key={ds.id} value={ds.id}>
                    {ds.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Selector de tabla */}
          <div className="flex-1">
            <Select
              value={tableName}
              onValueChange={onTableChange}
              disabled={readOnly || !dataSourceId || tables.length === 0}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder={ui.tablePlaceholder} />
              </SelectTrigger>
              <SelectContent>
                {tables.map((table) => (
                  <SelectItem key={table.name} value={table.name}>
                    {getTableAliasForSource(
                      selectedDb?.typeOfOrigin,
                      table.name,
                      table.alias ?? table.name
                    )}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}
    </StepWrapper>
  );
};

export default StepDataAndTable;
