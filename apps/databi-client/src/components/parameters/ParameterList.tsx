import { useState } from 'react';
import { Sliders, SearchX } from 'lucide-react';
import { EmptyState } from '@/components/emptyState';
import { ParameterGroupCard } from '@/components/parameters/ParameterGroupCard';
import { ParameterConfigurationModal } from '@/components/parameters/ParameterConfigurationModal';
import type { ParameterGroup } from '@/components/parameters/parameterGrouping';
import type { VirtualParameterStatus } from '@ikxvxn/databi-sharedtypes';
import type { StatusConfig } from '@/config/pagesSchema';

const SKELETON_COUNT = 5;

interface ParameterListProps {
  groups: ParameterGroup[];
  loading: boolean;
  error: string | null;
  noDataText: string;
  noFilteredText: string;
  statusConfig: Record<VirtualParameterStatus, StatusConfig>;
  noData: boolean;
  noFilteredData: boolean;
}

export function ParameterList({
  groups,
  loading,
  error,
  noDataText,
  noFilteredText,
  statusConfig,
  noData,
  noFilteredData,
}: ParameterListProps) {
  const [selectedGroupKey, setSelectedGroupKey] = useState<string | null>(null);
  const selectedGroup = groups.find((group) => group.key === selectedGroupKey) ?? null;

  if (loading) {
    return (
      <div className="flex min-h-0 flex-col gap-2">
        {Array.from({ length: SKELETON_COUNT }).map((_, i) => (
          <ParameterGroupCard
            key={i}
            tableLabel=""
            dataSourceName=""
            parameters={[]}
            statusConfig={statusConfig}
            loading
            onOpen={() => undefined}
          />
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
      <div className="databi-reveal flex min-h-0 flex-col gap-2">
        {groups.map((group) => (
          <ParameterGroupCard
            key={group.key}
            tableLabel={group.tableLabel}
            dataSourceName={group.dataSourceName}
            dataSourceCreatedAt={group.dataSourceCreatedAt}
            parameters={group.parameters}
            statusConfig={statusConfig}
            onOpen={() => setSelectedGroupKey(group.key)}
          />
        ))}
      </div>
      <ParameterConfigurationModal
        group={selectedGroup}
        open={Boolean(selectedGroup)}
        onOpenChange={(open) => !open && setSelectedGroupKey(null)}
      />
    </>
  );
}
