import { Suspense } from 'react';
import { useSelector } from 'react-redux';
import { selectOriginTypeMap } from '@/store/dataSourceSlice';
import { DataSourceCard } from '@/components/dataSourceCard';
import { TypeOfOriginEnum } from '@ikxvxn/databi-sharedtypes';
import { DataSourceCardSkeleton } from '@/components/dataSourceCardSkeleton';
import { EmptyState } from '@/components/emptyState';
import { Database, SearchX } from 'lucide-react';
import { ServerOff } from 'lucide-react';

interface DataSourceListProps {
  itemsPerPage: number;
  currentItems: any[];
  noData: boolean;
  noFilteredData: boolean;
  pageDataSources: any;
  statusConfig: any;
  loading?: boolean;
}

export function DataSourceList({
  itemsPerPage,
  currentItems,
  noData,
  noFilteredData,
  pageDataSources,
  statusConfig,
  loading,
}: DataSourceListProps) {
  const originTypeMap = useSelector(selectOriginTypeMap);
  const error = useSelector((state: any) => state.dataSources.error);
  const isLoading = useSelector((state: any) => state.dataSources.loading);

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
          // derive formatted origin label from originTypeMap
          let formatted: string | undefined;
          if (typeof source.typeOfOrigin === 'number') {
            formatted = originTypeMap.get(source.typeOfOrigin as number);
          } else if (typeof source.typeOfOrigin === 'string') {
            // try to resolve enum key -> numeric value, then lookup map
            const enumObj = TypeOfOriginEnum as unknown as Record<string, string | number>;
            if (enumObj[source.typeOfOrigin] !== undefined) {
              const num = Number(enumObj[source.typeOfOrigin]);
              formatted = originTypeMap.get(num);
            } else {
              // fallback: use the raw string (could already be formatted)
              formatted = source.typeOfOrigin;
            }
          }

          return (
            <DataSourceCard
              key={source.id}
              source={{ ...source, typeOfOriginFormatted: formatted }}
              statusConfig={statusConfig[source.status]}
              ariaLabels={pageDataSources.ariaLabels}
            />
          );
        })
      )}
    </div>
  );
}
