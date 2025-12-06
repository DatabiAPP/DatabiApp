import { Suspense } from 'react';
import { useSelector } from 'react-redux';
import { selectOriginTypeMap } from '@/store/dataSourceSlice';
import { DataSourceCard } from '@/components/dataSourceCard';
import { DataSourceCardSkeleton } from '@/components/dataSourceCardSkeleton';
import { EmptyState } from '@/components/emptyState';
import { Database, SearchX } from 'lucide-react';

interface DataSourceListProps {
  itemsPerPage: number;
  currentItems: any[];
  noData: boolean;
  noFilteredData: boolean;
  pageDataSources: any;
  statusConfig: any;
}

export function DataSourceList({
  itemsPerPage,
  currentItems,
  noData,
  noFilteredData,
  pageDataSources,
  statusConfig,
}: DataSourceListProps) {
  const originTypeMap = useSelector(selectOriginTypeMap);

  return (
    <div className="flex flex-col gap-2 min-h-[405px]">
      <Suspense
        fallback={
          <>
            {Array.from({ length: itemsPerPage }).map((_, i) => (
              <DataSourceCardSkeleton key={i} />
            ))}
          </>
        }
      >
        {noData ? (
          <EmptyState text={pageDataSources.noExternalSources} icon={<Database />} />
        ) : noFilteredData ? (
          <EmptyState text={pageDataSources.noResults} icon={<SearchX />} />
        ) : (
          currentItems.map((source) => (
            <DataSourceCard
              key={source.id}
              source={{ ...source, typeOfOriginFormatted: originTypeMap.get(source.typeOfOrigin) }}
              statusConfig={statusConfig[source.status]}
              ariaLabels={pageDataSources.ariaLabels}
            />
          ))
        )}
      </Suspense>
    </div>
  );
}
