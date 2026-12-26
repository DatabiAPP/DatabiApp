'use client';

import React, { useMemo } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { Skeleton, SkeletonTransition } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { AlertCircle } from 'lucide-react';
import type { TypeOfOriginEnum } from '@ikxvxn/databi-sharedtypes';
import { getTableAliasForSource } from '@/i18n/sourceAliases';
import { getSourceTableOptions, type SourceTableOption } from '@/config/visibleSchema';

interface DataSourceItem {
  id: string;
  name: string;
  tables: SourceTableOption[] | null;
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
  loading?: boolean;
  disabled?: boolean;
}

function TableSelector({
  dataSources,
  selectedDbId,
  selectedTableName,
  onDbChange,
  onTableChange,
  labels,
  loading = false,
  disabled = false,
}: TableSelectorProps) {
  const selectedDb = useMemo(
    () => dataSources.find((ds) => ds.id === selectedDbId),
    [dataSources, selectedDbId]
  );

  const tableOptions = useMemo(() => getSourceTableOptions(selectedDb), [selectedDb]);

  return (
    <div className="flex flex-col sm:flex-row gap-4">
      <div className="flex-1">
        <SubseccionTitleGroup title={labels.selectDb} ordinal={labels.dbOrdinal} />
        <SkeletonTransition loading={loading} skeleton={<Skeleton className="h-9 w-full" />}>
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
        </SkeletonTransition>
      </div>

      <div className="flex-1">
        <SubseccionTitleGroup title={labels.selectTable} ordinal={labels.tableOrdinal} />
        <SkeletonTransition loading={loading} skeleton={<Skeleton className="h-9 w-full" />}>
          <Select
            key={selectedDbId}
            value={selectedTableName}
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
        </SkeletonTransition>
      </div>
    </div>
  );
}

export default React.memo(TableSelector);
