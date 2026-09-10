'use client';
import { Database, DatabaseZap } from 'lucide-react';
import { useState } from 'react';
import { useFilteredData } from '@/hooks/useFilteredData';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { FloatingActionButton } from '@/components/floatingActionButton';
import { DataPagination } from '@/components/dataPagination';
import { getLocaleTexts } from '@/i18n';
import { getStatusConfig } from '@/config/pagesSchema';
import { useAppSelector } from '@/hooks/useStore';
import { selectNormalizedDataSources, type NormalizedDataSource } from '@/store/dataSourceSlice';
import { selectSelectedCompanyId } from '@/store/authSlice';
import React, { Suspense } from 'react';
import ConfirmModal from '@/components/appModals/ConfirmModal';
import { useDeleteDataSource } from '@/hooks/useDeleteDataSource';
import { DataSourceFilters } from '@/components/dataSources/DataSourceFilters';
import { DataSourceList } from '@/components/dataSources/DataSourceList';
import { DataSourceMobileFilters } from '@/components/dataSources/DataSourceMobileFilters';
import { DataSourceModalMode } from '@/types/dataSourceModal';
import { ActionButton } from '@/components/ui/action-button';
import { DATA_SOURCES_PAGE_SIZE } from '@/config/listPageSizes';
const DataSourceModal = React.lazy(() => import('@/components/appModals/DataSourceModal'));

export default function DataSourcesPage() {
  const dataSources = useAppSelector(selectNormalizedDataSources);
  const dataSourcesLoading = useAppSelector((state) => state.dataSources.loading);
  const selectedCompanyId = useAppSelector(selectSelectedCompanyId);
  const loadedCompanyId = useAppSelector((state) => state.dataSources.loadedCompanyId);
  const error = useAppSelector((state) => state.dataSources.error);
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
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [toDeleteId, setToDeleteId] = useState<string | undefined>(undefined);

  const { remove: removeDataSource } = useDeleteDataSource();
  const [showFilters, setShowFilters] = useState(false);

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
    DATA_SOURCES_PAGE_SIZE
  );

  // Configuración de estados y helpers
  const statusConfig = getStatusConfig(pageDataSources.status);
  const isFilterValue = (v: string | number | null | undefined): boolean => v !== '' && v != null;
  const hasActiveFilters =
    isFilterValue(filters.status) ||
    isFilterValue(filters.typeOfOrigin) ||
    String(searchQuery).trim() !== '';
  const initialLoading = !error && (!selectedCompanyId || loadedCompanyId !== selectedCompanyId);
  const noData = dataSources.length === 0 && !dataSourcesLoading && !initialLoading;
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

  const handleDeleteClick = (dataSourceId: string) => {
    setToDeleteId(dataSourceId);
    setIsDeleteConfirmOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!toDeleteId) return;
    // Revisar en servidor
    await removeDataSource(toDeleteId);
    setIsDeleteConfirmOpen(false);
    setToDeleteId(undefined);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 p-4 mx-2 relative">
      <SeccionTitleGroup
        title={pageDataSources.title}
        description={pageDataSources.description}
        Icon={Database}
        action={
          <ActionButton
            variant="primary"
            icon={<DatabaseZap />}
            onClick={handleAddDataSource}
            aria-label={pageDataSources.addButton}
          >
            {pageDataSources.addButtonShort}
          </ActionButton>
        }
      />

      <Card className="flex flex-1 flex-col gap-4 p-4 min-h-0">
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
            clearAriaLabel={common.ariaLabels.clearSearch}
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

        <div
          className={`flex min-h-0 flex-1 flex-col overscroll-contain ${
            dataSourcesLoading || initialLoading ? 'overflow-hidden' : 'overflow-y-auto'
          }`}
        >
          <DataSourceList
            itemsPerPage={DATA_SOURCES_PAGE_SIZE}
            currentItems={currentItems}
            isLoading={dataSourcesLoading || initialLoading}
            noData={noData}
            noFilteredData={noFilteredData}
            pageDataSources={pageDataSources}
            commonTexts={common}
            statusConfig={statusConfig}
            onCardClick={handleEditDataSource}
            onEdit={handleEditDataSource}
            onDelete={handleDeleteClick}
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
        className="sm:hidden"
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

      <ConfirmModal
        open={isDeleteConfirmOpen}
        onOpenChange={setIsDeleteConfirmOpen}
        title={common.confirmModal.deleteDataSourceTitle}
        description={common.confirmModal.deleteDataSourceDescription}
        confirmText={common.delete}
        cancelText={common.cancel}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
