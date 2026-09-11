import { useMemo, useState } from 'react';
import { List, Sliders, SearchX, Table2 } from 'lucide-react';
import { EmptyState } from '@/components/emptyState';
import { ParameterCard } from '@/components/parameters/ParameterCard';
import { ParameterGroupCard } from '@/components/parameters/ParameterGroupCard';
import {
  ParameterConfigurationModal,
  type ParameterGroup,
} from '@/components/parameters/ParameterConfigurationModal';
import { getParameterPresentation } from '@/i18n/sourceAliases';
import { getLocaleTexts } from '@/i18n';
import { Button } from '@/components/ui/button';
import type { VirtualParam, VirtualParameterStatus } from '@ikxvxn/databi-sharedtypes';
import type { StatusConfig } from '@/config/pagesSchema';

interface ParameterListProps {
  items: VirtualParam[];
  loading: boolean;
  error: string | null;
  noDataText: string;
  noFilteredText: string;
  statusConfig: Record<VirtualParameterStatus, StatusConfig>;
  dataSourceNames: Record<string, string>;
  dataSourceOrigins: Record<string, string | number>;
  noData: boolean;
  noFilteredData: boolean;
  skeletonCount: number;
  ariaLabels: {
    parameter: string;
    status: string;
    edit: string;
    delete: string;
  };
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
}

export function ParameterList({
  items,
  loading,
  error,
  noDataText,
  noFilteredText,
  statusConfig,
  dataSourceNames,
  dataSourceOrigins,
  noData,
  noFilteredData,
  skeletonCount,
  ariaLabels,
  onEdit,
  onDelete,
}: ParameterListProps) {
  const page = getLocaleTexts().pages.parameters;
  const [isGrouped, setIsGrouped] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState<ParameterGroup | null>(null);

  const groups = useMemo(() => {
    const grouped = new Map<string, ParameterGroup>();
    for (const parameter of items) {
      const key = `${parameter.externalDbId}:${parameter.tableName}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.parameters.push(parameter);
        continue;
      }

      const presentation = getParameterPresentation(
        dataSourceOrigins[parameter.externalDbId],
        parameter.tableName,
        parameter.name
      );
      grouped.set(key, {
        key,
        tableName: parameter.tableName,
        tableLabel: presentation.table ?? parameter.tableName,
        dataSourceName: dataSourceNames[parameter.externalDbId] ?? parameter.externalDbId,
        dataSourceOrigin: dataSourceOrigins[parameter.externalDbId],
        parameters: [parameter],
      });
    }
    return Array.from(grouped.values()).sort((a, b) =>
      `${a.dataSourceName} ${a.tableLabel}`.localeCompare(`${b.dataSourceName} ${b.tableLabel}`)
    );
  }, [items, dataSourceNames, dataSourceOrigins]);

  if (loading) {
    return (
      <div className="flex min-h-0 flex-col gap-2">
        {Array.from({ length: skeletonCount }).map((_, i) => (
          <ParameterCard key={i} loading ariaLabels={ariaLabels} />
        ))}
      </div>
    );
  }

  if (error) {
    return <EmptyState text={error} icon={<Sliders />} />;
  }

  if (noData) {
    return <EmptyState text={noDataText} icon={<Sliders />} />;
  }

  if (noFilteredData) {
    return <EmptyState text={noFilteredText} icon={<SearchX />} />;
  }

  return (
    <>
      <div className="flex min-h-0 flex-col gap-2">
        <div className="flex justify-end">
          <div className="inline-flex rounded-md border p-1" role="group" aria-label="Vista de parámetros">
            <Button
              type="button"
              size="sm"
              variant={isGrouped ? 'default' : 'ghost'}
              aria-pressed={isGrouped}
              title={page.groupedView}
              onClick={() => setIsGrouped(true)}
            >
              <Table2 className="size-4" />
              <span className="hidden sm:inline">Agrupada</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={!isGrouped ? 'default' : 'ghost'}
              aria-pressed={!isGrouped}
              title={page.individualView}
              onClick={() => setIsGrouped(false)}
            >
              <List className="size-4" />
              <span className="hidden sm:inline">Individual</span>
            </Button>
          </div>
        </div>
        {isGrouped
          ? groups.map((group) => (
              <ParameterGroupCard
                key={group.key}
                tableLabel={group.tableLabel}
                tableName={group.tableName}
                dataSourceName={group.dataSourceName}
                parameterCount={group.parameters.length}
                onOpen={() => setSelectedGroup(group)}
              />
            ))
          : items.map((param) => (
              <ParameterCard
                key={param.id}
                parameter={param}
                statusConfig={statusConfig}
                dataSourceName={dataSourceNames[param.externalDbId]}
                dataSourceOrigin={dataSourceOrigins[param.externalDbId]}
                ariaLabels={ariaLabels}
                onEdit={() => onEdit(param.id ?? '')}
                onDelete={() => onDelete(param.id ?? '')}
              />
            ))}
      </div>
      <ParameterConfigurationModal
        group={selectedGroup}
        open={Boolean(selectedGroup)}
        onOpenChange={(open) => !open && setSelectedGroup(null)}
      />
    </>
  );
}
