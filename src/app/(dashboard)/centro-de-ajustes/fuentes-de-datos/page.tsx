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
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import {
  fetchDataSources,
  selectNormalizedDataSources,
  type NormalizedDataSource,
} from '@/store/dataSourceSlice';
import React, { Suspense } from 'react';
import { DataSourceHeader } from '@/components/dataSources/DataSourceHeader';
import { DataSourceFilters } from '@/components/dataSources/DataSourceFilters';
import { DataSourceList } from '@/components/dataSources/DataSourceList';
import { DataSourceMobileFilters } from '@/components/dataSources/DataSourceMobileFilters';
import { DataSourceModalMode } from '@/types/dataSourceModal';
const DataSourceModal = React.lazy(() => import('@/components/appModals/DataSourceModal'));

export default function DataSourcesPage() {
  const dataSources = useAppSelector(selectNormalizedDataSources);
  const error = useAppSelector((state) => state.dataSources.error);
  const dispatch = useAppDispatch();

  // Locale y textos
  const locale = getLocaleTexts();
  const pageDataSources = locale.pages.dataSources;
  const common = locale.common;

  // Configuración de filtros
  const filterConfigs: { attribute: keyof NormalizedDataSource; allLabel: string }[] = [
    { attribute: 'status', allLabel: pageDataSources.allStatuses },
    { attribute: 'typeOfOrigin', allLabel: pageDataSources.allSources },
  ];

  // Estado UI
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<DataSourceModalMode>(DataSourceModalMode.Create);
  const [selectedDataSourceId, setSelectedDataSourceId] = useState<string | undefined>(undefined);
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
  const isFilterValue = (v: string | number | null | undefined): boolean => v !== '' && v != null;
  const hasActiveFilters =
    isFilterValue(filters.status) ||
    isFilterValue(filters.typeOfOrigin) ||
    String(searchQuery).trim() !== '';
  const noData = dataSources.length === 0;
  const noFilteredData = currentItems.length === 0;
  const isDisabled = Boolean(noData || error);

  const handleAddDataSource = () => {
    setModalMode(DataSourceModalMode.Create);
    setSelectedDataSourceId(undefined);
    setIsModalOpen(true);
  };

  const handleEditDataSource = (dataSourceId: string) => {
    setModalMode(DataSourceModalMode.Edit);
    setSelectedDataSourceId(dataSourceId);
    setIsModalOpen(true);
  };

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 mx-2 relative">
      <SeccionTitleGroup title={pageDataSources.title} description={pageDataSources.description} />

      <Card className="flex flex-col gap-4 p-4">
        <DataSourceHeader
          subtitle={pageDataSources.subtitle}
          addButtonShort={pageDataSources.addButtonShort}
          addButtonAria={pageDataSources.addButton}
          onAdd={handleAddDataSource}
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
            onCardClick={handleEditDataSource}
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
        onClick={handleAddDataSource}
        icon={DatabaseZap}
        ariaLabel={pageDataSources.addButton}
      />

      <Suspense fallback={null}>
        <DataSourceModal
          key={`${modalMode}-${selectedDataSourceId ?? 'new'}`}
          mode={modalMode}
          dataSourceId={selectedDataSourceId}
          open={isModalOpen}
          onOpenChange={setIsModalOpen}
        />
      </Suspense>
    </div>
  );
}
