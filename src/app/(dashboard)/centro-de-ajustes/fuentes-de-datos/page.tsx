'use client';
import { DatabaseZap } from 'lucide-react';
import { useState } from 'react';
import { useFilteredData } from '@/hooks/useFilteredData';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { FloatingActionButton } from '@/components/floatingActionButton';
import { DataPagination } from '@/components/dataPagination';
import { getLocaleTexts } from '@/i18n';
import { getStatusConfig } from '@/config/pagesSchema';
import { IExternalDbClient } from '@ikxvxn/databi-sharedtypes';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { addDataSource } from '@/store/dataSourceSlice';
import { fetchDataSources } from '@/store/dataSourceSlice';
import React, { Suspense } from 'react';
import { DataSourceHeader } from '@/components/dataSources/DataSourceHeader';
import { DataSourceFilters } from '@/components/dataSources/DataSourceFilters';
import { DataSourceList } from '@/components/dataSources/DataSourceList';
import { DataSourceMobileFilters } from '@/components/dataSources/DataSourceMobileFilters';
const AddDataSourceModal = React.lazy(() => import('@/components/appModals/AddDataSourceModal'));

export default function DataSourcesPage() {
  // Redux
  const dataSources = useAppSelector((state) => state.dataSources.items);
  const error = useAppSelector((state) => state.dataSources.error);
  const dispatch = useAppDispatch();

  // Locale y textos
  const locale = getLocaleTexts();
  const pageDataSources = locale.pages.dataSources;
  const common = locale.common;

  // Configuración de filtros
  const filterConfigs: { attribute: keyof IExternalDbClient; allLabel: string }[] = [
    { attribute: 'status', allLabel: pageDataSources.allStatuses },
    { attribute: 'typeOfOrigin', allLabel: pageDataSources.allSources },
  ];

  // Estado UI
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const itemsPerPage = 5;

  // Cargar fuentes al montar la página
  React.useEffect(() => {
    dispatch(fetchDataSources('default'));
  }, [dispatch]);

  // Hook de filtros y paginación
  const {
    filters,
    setFilters,
    filterOptions,
    searchQuery,
    setSearchQuery,
    currentPage,
    setCurrentPage,
    currentItems,
    totalItems,
    totalPages,
    resetFilters,
  } = useFilteredData(
    dataSources,
    filterConfigs,
    { status: '', typeOfOrigin: '' },
    '',
    itemsPerPage
  );

  // Configuración de estados y helpers
  const statusConfig = getStatusConfig(pageDataSources.status);
  const isFilterValue = (v: any) => v !== '' && v != null;
  const hasActiveFilters =
    // status (could be string or numeric) -> non-empty and not null
    isFilterValue(filters.status) ||
    // typeOfOrigin (could be string/number) -> non-empty and not null
    isFilterValue(filters.typeOfOrigin) ||
    // search query
    String(searchQuery).trim() !== '';
  const noData = dataSources.length === 0;
  const noFilteredData = currentItems.length === 0;
  const isDisabled = Boolean(noData || error);

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 mx-2 relative">
      <SeccionTitleGroup title={pageDataSources.title} description={pageDataSources.description} />

      <Card className="flex flex-col gap-4 p-4">
        <DataSourceHeader
          subtitle={pageDataSources.subtitle}
          addButtonShort={pageDataSources.addButtonShort}
          addButtonAria={pageDataSources.addButton}
          onAdd={() => setIsModalOpen(true)}
        />

        <div className="flex flex-col gap-3">
          <DataSourceFilters
            filters={filters}
            filterOptions={filterOptions}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            setFilters={setFilters}
            setCurrentPage={setCurrentPage}
            showFilters={showFilters}
            setShowFilters={setShowFilters}
            hasActiveFilters={hasActiveFilters}
            resetFilters={resetFilters}
            isDisabled={isDisabled}
            pageDataSources={pageDataSources}
            common={common}
          />

          <div
            className={`overflow-hidden transition-all duration-500 lg:hidden ${
              showFilters ? 'max-h-[120px] opacity-100 mb-0' : 'max-h-0 opacity-0 -mb-2'
            }`}
          >
            <DataSourceMobileFilters
              filters={filters}
              filterOptions={filterOptions}
              setFilters={setFilters}
              setCurrentPage={setCurrentPage}
              isDisabled={isDisabled}
              pageDataSources={pageDataSources}
            />
          </div>
        </div>

        <div className="flex flex-col gap-2 min-h-[405px]">
          <DataSourceList
            itemsPerPage={itemsPerPage}
            currentItems={currentItems}
            noData={noData}
            noFilteredData={noFilteredData}
            pageDataSources={pageDataSources}
            statusConfig={statusConfig}
          />
        </div>

        <Separator />

        <DataPagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          ariaLabel={pageDataSources.pagination.ariaLabel}
          previousText={common.previous}
          nextText={common.next}
          goToPageText={common.ariaLabels.goToPage}
          disabled={isDisabled}
        />
      </Card>

      <FloatingActionButton
        onClick={() => setIsModalOpen(true)}
        icon={DatabaseZap}
        ariaLabel={pageDataSources.addButton}
      />

      <Suspense fallback={null}>
        <AddDataSourceModal open={isModalOpen} onOpenChange={setIsModalOpen} />
      </Suspense>
    </div>
  );
}
