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
const SKELETON_COUNT = 5;

interface DataSourceListProps {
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
  canEdit?: boolean;
  canDelete?: boolean;
}

export function DataSourceList({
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
  canEdit = true,
  canDelete = true,
}: DataSourceListProps) {
  const originTypeMap = useAppSelector(selectOriginTypeMap);
  const error = useAppSelector((state) => state.dataSources.error);

  const cardAriaLabels = {
    dataSource: pageDataSources.ariaLabels.dataSource,
    status: pageDataSources.ariaLabels.status,
    edit: commonTexts.ariaLabels.edit,
    delete: commonTexts.ariaLabels.delete,
  };

  return (
    <div
      key={isLoading ? 'loading' : 'ready'}
      className={`${isLoading ? '' : 'databi-reveal '}flex min-h-0 flex-1 flex-col gap-2`}
    >
      {isLoading ? (
        <>
          {Array.from({ length: SKELETON_COUNT }).map((_, i) => (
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
              onClick={onCardClick ? () => onCardClick(source.id) : undefined}
              onEdit={() => onEdit?.(source.id)}
              onDelete={() => onDelete?.(source.id)}
              canEdit={canEdit}
              canDelete={canDelete}
            />
          );
        })
      )}
    </div>
  );
}
