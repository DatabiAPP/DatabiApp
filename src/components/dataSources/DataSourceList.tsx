import { useAppSelector } from '@/hooks/useStore';
import { selectOriginTypeMap, type NormalizedDataSource } from '@/store/dataSourceSlice';
import { DataSourceCard } from '@/components/dataSourceCard';
import { DataSourceCardSkeleton } from '@/components/dataSourceCardSkeleton';
import { EmptyState } from '@/components/emptyState';
import { Database, SearchX, ServerOff } from 'lucide-react';
import type { getLocaleTexts } from '@/i18n';
import type { StatusConfig } from '@/config/pagesSchema';
import type { DataSourceStatus } from '@ikxvxn/databi-sharedtypes';

type LocaleDataSources = ReturnType<typeof getLocaleTexts>['pages']['dataSources'];

interface DataSourceListProps {
  itemsPerPage: number;
  currentItems: NormalizedDataSource[];
  noData: boolean;
  noFilteredData: boolean;
  pageDataSources: LocaleDataSources;
  statusConfig: Record<DataSourceStatus, StatusConfig>;
  onCardClick?: (dataSourceId: string) => void;
}

export function DataSourceList({
  itemsPerPage,
  currentItems,
  noData,
  noFilteredData,
  pageDataSources,
  statusConfig,
  onCardClick,
}: DataSourceListProps) {
  const originTypeMap = useAppSelector(selectOriginTypeMap);
  const error = useAppSelector((state) => state.dataSources.error);
  const isLoading = useAppSelector((state) => state.dataSources.loading);

  return (
    <div className="flex flex-col gap-2 min-h-[405px]">
      {isLoading ? (
        <>
          {Array.from({ length: itemsPerPage }).map((_, i) => (
            <DataSourceCardSkeleton key={i} />
          ))}
        </>
      ) : error ? (
        <EmptyState text={pageDataSources.serverError} icon={<ServerOff />} />
      ) : noData ? (
        <EmptyState text={pageDataSources.noExternalSources} icon={<Database />} />
      ) : noFilteredData ? (
        <EmptyState text={pageDataSources.noResults} icon={<SearchX />} />
      ) : (
        currentItems.map((source) => {
          const formatted = originTypeMap.get(source.typeOfOrigin);
          return (
            <DataSourceCard
              key={source.id}
              source={{ ...source, typeOfOriginFormatted: formatted }}
              statusConfig={statusConfig[source.status as DataSourceStatus] ?? statusConfig.unknown}
              ariaLabels={pageDataSources.ariaLabels}
              onClick={() => onCardClick?.(source.id)}
            />
          );
        })
      )}
    </div>
  );
}
