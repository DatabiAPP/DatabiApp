import { useAppSelector } from '@/hooks/useStore';
import { selectOriginTypeMap, type NormalizedDataSource } from '@/store/dataSourceSlice';
import { DataSourceCard } from '@/components/dataSourceCard';
import { EmptyState } from '@/components/emptyState';
import { Database, SearchX, ServerOff } from 'lucide-react';
import { getLocaleTexts } from '@/i18n';
import type { StatusConfig } from '@/config/pagesSchema';
import type { DataSourceStatus } from '@ikxvxn/databi-sharedtypes';

type LocaleDataSources = ReturnType<typeof getLocaleTexts>['pages']['dataSources'];
type LocaleCommon = ReturnType<typeof getLocaleTexts>['common'];

interface DataSourceListProps {
  itemsPerPage: number;
  currentItems: NormalizedDataSource[];
  isLoading?: boolean;
  noData: boolean;
  noFilteredData: boolean;
  pageDataSources: LocaleDataSources;
  commonTexts: LocaleCommon;
  statusConfig: Record<DataSourceStatus, StatusConfig>;
  onCardClick?: (dataSourceId: string) => void;
  onEdit?: (dataSourceId: string) => void;
  onDelete?: (dataSourceId: string) => void;
}

export function DataSourceList({
  itemsPerPage,
  currentItems,
  isLoading,
  noData,
  noFilteredData,
  pageDataSources,
  commonTexts,
  statusConfig,
  onCardClick,
  onEdit,
  onDelete,
}: DataSourceListProps) {
  const originTypeMap = useAppSelector(selectOriginTypeMap);
  const error = useAppSelector((state) => state.dataSources.error);
  const skeletonCount = Math.min(itemsPerPage, 8);

  const cardAriaLabels = {
    dataSource: pageDataSources.ariaLabels.dataSource,
    status: pageDataSources.ariaLabels.status,
    edit: commonTexts.ariaLabels.edit,
    delete: commonTexts.ariaLabels.delete,
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {isLoading ? (
        <>
          {Array.from({ length: skeletonCount }).map((_, i) => (
            <DataSourceCard key={i} loading ariaLabels={cardAriaLabels} />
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
              ariaLabels={cardAriaLabels}
              onClick={() => onCardClick?.(source.id)}
              onEdit={() => onEdit?.(source.id)}
              onDelete={() => onDelete?.(source.id)}
            />
          );
        })
      )}
    </div>
  );
}
