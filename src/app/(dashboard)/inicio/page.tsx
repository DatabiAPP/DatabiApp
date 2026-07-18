'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { RefreshCw, Table2, Database } from 'lucide-react';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { Card } from '@/components/ui/card';

import { Separator } from '@/components/ui/separator';
import { DataPagination } from '@/components/dataPagination';
import { SearchInput } from '@/components/searchInput';
import { EmptyState } from '@/components/emptyState';
import { getLocaleTexts } from '@/i18n';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { selectSelectedCompanyId } from '@/store/authSlice';
import { fetchDataSources, selectNormalizedDataSources } from '@/store/dataSourceSlice';
import { useTableViewer } from '@/hooks/useTableViewer';
import { useDynamicPageSize } from '@/hooks/useDynamicPageSize';
import DataTable from '@/components/tableViewer/DataTable';
import TableSelector from '@/components/tableViewer/TableSelector';
import { SectionHeader } from '@/components/sectionHeader';
import { StatItem } from '@/components/statItem';

export default function DataViewerPage() {
  const dispatch = useAppDispatch();
  const selectedCompanyId = useAppSelector(selectSelectedCompanyId);
  const dataSources = useAppSelector(selectNormalizedDataSources);
  const dataSourcesLoading = useAppSelector((state) => state.dataSources.loading);
  const locale = getLocaleTexts();
  const pageTexts = locale.pages.dataViewer;
  const common = locale.common;

  const { pageSize, containerRef } = useDynamicPageSize();
  const [selectedDbId, setSelectedDbId] = useState<string>('');
  const [selectedTableName, setSelectedTableName] = useState<string>('');
  const [searchInput, setSearchInput] = useState('');

  // Cargar fuentes de datos. No se hace early-return si aún no hay
  // selectedCompanyId: el thunk resuelve el companyId desde el store/localStorage,
  // igual que la página de parámetros, para que el fetch ocurra automáticamente.
  useEffect(() => {
    dispatch(fetchDataSources(selectedCompanyId ?? undefined));
  }, [dispatch, selectedCompanyId]);

  // Determinar si hay selección válida
  const canLoadData = Boolean(selectedDbId && selectedTableName);

  // Hook del visor (solo cuando hay selección válida)
  const viewerResult = useTableViewer({
    externalDbId: selectedDbId || 'placeholder',
    tableName: selectedTableName || 'placeholder',
    limit: pageSize,
  });

  // Handlers
  const handleDbChange = useCallback((dbId: string) => {
    setSelectedDbId(dbId);
    setSelectedTableName(''); // Reset tabla al cambiar BD
    setSearchInput('');
  }, []);

  const handleTableChange = useCallback((tableName: string) => {
    setSelectedTableName(tableName);
    setSearchInput('');
  }, []);

  const handleSearchChange = useCallback((query: string) => {
    setSearchInput(query);
  }, []);

  // Debounce búsqueda
  useEffect(() => {
    if (!canLoadData) return;

    const timer = setTimeout(() => {
      viewerResult.search(searchInput);
    }, 500);

    return () => clearTimeout(timer);
  }, [searchInput, canLoadData]);

  const handleRefresh = useCallback(() => {
    if (canLoadData) {
      viewerResult.refresh();
    }
  }, [canLoadData, viewerResult]);

  // Labels para selector
  const selectorLabels = useMemo(
    () => ({
      selectDb: pageTexts.selectDb,
      selectTable: pageTexts.selectTable,
      dbPlaceholder: pageTexts.dbPlaceholder,
      tablePlaceholder: pageTexts.tablePlaceholder,
      notSyncedTooltip: pageTexts.notSyncedTooltip,
      dbOrdinal: 1,
      tableOrdinal: 2,
    }),
    [pageTexts]
  );

  // Mostrar resultados
  const showingText = useMemo(() => {
    if (!canLoadData) return pageTexts.noSelection;
    if (viewerResult.totalItems === 0) return pageTexts.noData;
    return pageTexts.showingResults
      .replace('{count}', String(viewerResult.data.length))
      .replace('{total}', String(viewerResult.totalItems));
  }, [
    canLoadData,
    viewerResult.data.length,
    viewerResult.totalItems,
    pageTexts.showingResults,
    pageTexts.noSelection,
    pageTexts.noData,
  ]);

  return (
    <div className="flex flex-1 flex-col gap-4 p-4">
      <SeccionTitleGroup title={pageTexts.title} description={pageTexts.description} />

      <Card className="flex flex-1 flex-col gap-4 p-4 min-h-0">
        <SectionHeader title={pageTexts.title} Icon={Database}>
          {canLoadData && (viewerResult.totalItems > 0 || viewerResult.lastSync) && (
            <div className="flex flex-row gap-6">
              {viewerResult.totalItems > 0 && (
                <StatItem icon={Table2}>{viewerResult.totalItems}</StatItem>
              )}

              {viewerResult.lastSync && (
                <StatItem icon={RefreshCw} dateTime={String(viewerResult.lastSync)}>
                  {new Date(viewerResult.lastSync).toLocaleDateString()}
                </StatItem>
              )}
            </div>
          )}
        </SectionHeader>

        <TableSelector
          dataSources={dataSources}
          selectedDbId={selectedDbId}
          selectedTableName={selectedTableName}
          onDbChange={handleDbChange}
          onTableChange={handleTableChange}
          labels={selectorLabels}
          disabled={dataSourcesLoading}
        />

        <Separator />

        {canLoadData && (
          <div className="flex items-center gap-4">
            <div className="flex-1">
              <SearchInput
                value={searchInput}
                onChange={handleSearchChange}
                placeholder={pageTexts.searchPlaceholder}
                ariaLabel={pageTexts.searchPlaceholder}
                clearAriaLabel={common.ariaLabels.clearSearch}
              />
            </div>
            <div
              className="flex items-center justify-center size-10 border rounded-md bg-background"
              role="status"
            >
              <RefreshCw
                className={`size-4 ${viewerResult.loading ? 'animate-spin text-primary' : 'text-muted-foreground'}`}
              />
            </div>
          </div>
        )}

        {canLoadData ? (
          <div className="flex flex-1 flex-col min-h-0">
            <div
              ref={containerRef}
              className={`flex-1 min-h-0 border rounded-lg overflow-auto transition-opacity duration-300 ${
                viewerResult.loading ? 'opacity-60' : 'opacity-100'
              }`}
            >
              <DataTable
                columns={viewerResult.columns}
                data={viewerResult.data}
                loading={viewerResult.loading}
                emptyText={pageTexts.noData}
                loadingText={pageTexts.loadingText}
                errorText={
                  viewerResult.error
                    ? `${pageTexts.errors.loadError}: ${viewerResult.error}`
                    : undefined
                }
                boolLabels={{ true: pageTexts.boolTrue, false: pageTexts.boolFalse }}
                skeletonRows={pageSize}
              />
            </div>

            <div className="mt-4">
              <Separator />
              <DataPagination
                currentPage={viewerResult.page}
                totalPages={Math.max(1, viewerResult.totalPages)}
                onPageChange={viewerResult.goToPage}
                ariaLabel={pageTexts.pagination.ariaLabel}
                previousText={common.previous}
                nextText={common.next}
                goToPageText={common.ariaLabels.goToPage}
                disabled={viewerResult.loading || viewerResult.totalPages <= 1}
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-1 items-center justify-center border rounded-lg min-h-[400px]">
            <EmptyState icon={<Database />} text={pageTexts.noSelection} />
          </div>
        )}
      </Card>
    </div>
  );
}
