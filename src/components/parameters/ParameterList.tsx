import { Sliders, SearchX } from 'lucide-react';
import { EmptyState } from '@/components/emptyState';
import { ParameterCard } from '@/components/parameters/ParameterCard';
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
        <div className="flex min-h-0 flex-col gap-2">
      {items.map((param) => (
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
  );
}
