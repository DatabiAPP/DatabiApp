'use client';

import React, { useEffect, useMemo } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { AlertCircle } from 'lucide-react';
import type { DataSourceListTable } from '@ikxvxn/databi-sharedtypes';
import { defaultTablesByExternalDb, TypeOfOriginEnum } from '@ikxvxn/databi-sharedtypes';
import { getTableAliasForSource } from '@/i18n/sourceAliases';

type TableOption = Pick<DataSourceListTable, 'name' | 'alias' | 'initiallySynced'>;

interface DataSourceItem {
  id: string;
  name: string;
  tables: TableOption[] | null;
  typeOfOrigin?: TypeOfOriginEnum;
}

export interface TableSelectorLabels {
  selectDb: string;
  selectTable: string;
  dbPlaceholder: string;
  tablePlaceholder: string;
  notSyncedTooltip: string;
  dbOrdinal?: number;
  tableOrdinal?: number;
}

interface TableSelectorProps {
  dataSources: DataSourceItem[];
  selectedDbId: string;
  selectedTableName: string;
  onDbChange: (dbId: string) => void;
  onTableChange: (tableName: string) => void;
  labels: TableSelectorLabels;
  disabled?: boolean;
}

function TableSelector({
  dataSources,
  selectedDbId,
  selectedTableName,
  onDbChange,
  onTableChange,
  labels,
  disabled = false,
}: TableSelectorProps) {
  const selectedDb = useMemo(
    () => dataSources.find((ds) => ds.id === selectedDbId),
    [dataSources, selectedDbId]
  );

  const tableOptions = useMemo<TableOption[]>(() => {
    const tables = selectedDb?.tables ?? [];
    if (tables.length > 0) {
      return tables;
    }

    if (selectedDb?.typeOfOrigin == null) {
      return [];
    }

    const origin = selectedDb.typeOfOrigin as TypeOfOriginEnum;
    const fallbackTables =
      (defaultTablesByExternalDb as Record<string, Array<{ table: string; alias?: string }>>)[
        String(origin)
      ] ?? [];

    return fallbackTables.map((table) => ({
      name: table.table,
      alias: table.alias,
      initiallySynced: true,
    }));
  }, [selectedDb]);

  useEffect(() => {
    if (!selectedTableName) return;

    const isStillAvailable = tableOptions.some((table) => table.name === selectedTableName);
    if (!isStillAvailable) {
      onTableChange('');
    }
  }, [onTableChange, selectedTableName, tableOptions]);

  return (
    <div className="flex flex-col sm:flex-row gap-4">
      <div className="flex-1">
        <SubseccionTitleGroup title={labels.selectDb} ordinal={labels.dbOrdinal} />
        <Select value={selectedDbId} onValueChange={onDbChange} disabled={disabled}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder={labels.dbPlaceholder} />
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

      <div className="flex-1">
        <SubseccionTitleGroup title={labels.selectTable} ordinal={labels.tableOrdinal} />
        <Select
          key={selectedDbId}
          value={selectedTableName || undefined}
          onValueChange={onTableChange}
          disabled={disabled || !selectedDbId || tableOptions.length === 0}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder={labels.tablePlaceholder} />
          </SelectTrigger>
          <SelectContent>
            {tableOptions.map((table) => (
              <SelectItem key={table.name} value={table.name}>
                <span className="flex items-center w-full gap-2">
                  <span className="flex-1 truncate">
                    {getTableAliasForSource(
                      selectedDb?.typeOfOrigin,
                      table.name,
                      table.alias || table.name
                    )}
                  </span>
                  {!table.initiallySynced && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <AlertCircle className="icon-sm text-muted-foreground flex-shrink-0" />
                      </TooltipTrigger>
                      <TooltipContent side="right">{labels.notSyncedTooltip}</TooltipContent>
                    </Tooltip>
                  )}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

export default React.memo(TableSelector);
