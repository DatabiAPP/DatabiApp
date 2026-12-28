'use client';
import { Database, DatabaseZap } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useFilteredData } from '@/hooks/useFilteredData';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { ActionButton } from '@/components/ui/action-button';
import { DataPagination } from '@/components/dataPagination';
import { getLocaleTexts } from '@/i18n';
import { getStatusConfig } from '@/config/pagesSchema';
import { useAppSelector } from '@/hooks/useStore';
import { useCompanyPermissions } from '@/hooks/useCompanyPermissions';
import { selectCurrentCompanyId } from '@/store/authSlice';
import { EmptyState } from '@/components/emptyState';
import { selectNormalizedDataSources, type NormalizedDataSource } from '@/store/dataSourceSlice';
import React, { Suspense } from 'react';
import ConfirmModal from '@/components/appModals/ConfirmModal';
import { useDeleteDataSource } from '@/hooks/useDeleteDataSource';
import { DataSourceFilters } from '@/components/dataSources/DataSourceFilters';
import { DataSourceList } from '@/components/dataSources/DataSourceList';
import { DataSourceMobileFilters } from '@/components/dataSources/DataSourceMobileFilters';
import { DataSourceModalMode } from '@/types/dataSourceModal';
const DataSourceModal = React.lazy(() => import('@/components/appModals/DataSourceModal'));

// Listados generales paginan de a 50 en vez de ajustarse al alto del viewport
const ITEMS_PER_PAGE = 50;

export default function DataSourcesPage() {
  const searchParams = useSearchParams();
  const dataSources = useAppSelector(selectNormalizedDataSources);
  const dataSourcesLoading = useAppSelector((state) => state.dataSources.loading);
  const error = useAppSelector((state) => state.dataSources.error);
  const selectedCompanyId = useAppSelector(selectCurrentCompanyId);
  const loadedCompanyId = useAppSelector((state) => state.dataSources.loadedCompanyId);
  const dataSourcesLoadedAt = useAppSelector((state) => state.dataSources.loadedAt);
  // Locale y textos
  const locale = getLocaleTexts();
  const pageDataSources = locale.pages.dataSources;
  const common = locale.common;

  // Configuración de filtros
  const filterConfigs = useMemo<{ attribute: keyof NormalizedDataSource; allLabel: string }[]>(
    () => [
      { attribute: 'status', allLabel: pageDataSources.allStatuses },
      { attribute: 'typeOfOrigin', allLabel: pageDataSources.allSources },
    ],
    [pageDataSources.allSources, pageDataSources.allStatuses]
  );
  const initialFilters = useMemo(() => ({ status: '', typeOfOrigin: '' }), []);

  // Estado UI
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<DataSourceModalMode>(DataSourceModalMode.Create);
  const [selectedDataSourceId, setSelectedDataSourceId] = useState<string | undefined>(undefined);
  const [initialSyncRunId, setInitialSyncRunId] = useState<string | undefined>(undefined);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [toDeleteId, setToDeleteId] = useState<string | undefined>(undefined);

  const { remove: removeDataSource } = useDeleteDataSource();
  const [showFilters, setShowFilters] = useState(false);
  const { status: permissionsStatus, hasPermission } = useCompanyPermissions();
  const permissionsLoading = permissionsStatus === 'idle' || permissionsStatus === 'loading';
  const permissionsReady = permissionsStatus === 'ready';
  const canRead = permissionsReady && hasPermission('data_source', 'read');
  const canCreate = permissionsReady && hasPermission('data_source', 'create');
  const canUpdate = permissionsReady && hasPermission('data_source', 'update');
  const canDelete = permissionsReady && hasPermission('data_source', 'delete');
  const canSync = permissionsReady && hasPermission('data_source', 'sync');
  const canAccessPage = canRead || canCreate || canUpdate || canSync || canDelete;
  const accessDenied = permissionsReady && !canAccessPage;
  const permissionsError = permissionsStatus === 'error';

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
    initialFilters,
    '',
    ITEMS_PER_PAGE
  );

  // Configuración de estados y helpers
  const statusConfig = getStatusConfig(pageDataSources.status);
  const isFilterValue = (v: string | number | null | undefined): boolean => v !== '' && v != null;
  const hasActiveFilters =
    isFilterValue(filters.status) ||
    isFilterValue(filters.typeOfOrigin) ||
    String(searchQuery).trim() !== '';
  const isInitialLoading =
    !error &&
    (!selectedCompanyId || loadedCompanyId !== selectedCompanyId || dataSourcesLoadedAt === null);
  const noData = dataSources.length === 0 && !isInitialLoading;
  const noFilteredData = currentItems.length === 0;
  const isDisabled = Boolean(permissionsLoading || accessDenied || permissionsError || isInitialLoading || noData || error);

  const handleAddDataSource = () => {
    if (!canCreate) return;
    setModalMode(DataSourceModalMode.Create);
    setSelectedDataSourceId(undefined);
    setInitialSyncRunId(undefined);
    setIsModalOpen(true);
  };

  const handleEditDataSource = (dataSourceId: string) => {
    if (!canRead && !canUpdate && !canSync) return;
    setModalMode(DataSourceModalMode.Edit);
    setSelectedDataSourceId(dataSourceId);
    setInitialSyncRunId(undefined);
    setIsModalOpen(true);
  };

  useEffect(() => {
    setIsModalOpen(false);
    setSelectedDataSourceId(undefined);
    setInitialSyncRunId(undefined);
    setIsDeleteConfirmOpen(false);
    setToDeleteId(undefined);
  }, [selectedCompanyId]);

  useEffect(() => {
    if (!dataSourcesLoadedAt || !selectedCompanyId || (!canRead && !canUpdate && !canSync)) return;

    const dataSourceId = searchParams.get('dataSourceId');
    const syncRunId = searchParams.get('syncRunId');
    if (!dataSourceId || !dataSources.some(source => source.id === dataSourceId)) return;

    setModalMode(DataSourceModalMode.Edit);
    setSelectedDataSourceId(dataSourceId);
    setInitialSyncRunId(syncRunId ?? undefined);
    setIsModalOpen(true);

    const url = new URL(window.location.href);
    url.searchParams.delete('dataSourceId');
    url.searchParams.delete('syncRunId');
    window.history.replaceState(
      window.history.state,
      '',
      `${url.pathname}${url.search}${url.hash}`
    );
  }, [canRead, canSync, canUpdate, dataSources, dataSourcesLoadedAt, searchParams, selectedCompanyId]);

  const handleDeleteClick = (dataSourceId: string) => {
    if (!canDelete) return;
    setToDeleteId(dataSourceId);
    setIsDeleteConfirmOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!toDeleteId || !canDelete) return;
    // Revisar en servidor
    await removeDataSource(toDeleteId);
    setIsDeleteConfirmOpen(false);
    setToDeleteId(undefined);
  };

  return (
    <div className="relative flex min-h-0 flex-1 flex-col gap-4 p-4 pb-20 md:pb-4">
      <SeccionTitleGroup
        title={pageDataSources.title}
        description={pageDataSources.description}
        Icon={Database}
        action={
          canCreate ? (
            <ActionButton
              responsive
              variant="primary"
              icon={<DatabaseZap />}
              onClick={handleAddDataSource}
              aria-label={pageDataSources.addButton}
            >
              {pageDataSources.addButtonShort}
            </ActionButton>
          ) : undefined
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
            className="expandable-list-content lg:hidden"
            data-state={showFilters ? 'open' : 'closed'}
            aria-hidden={!showFilters}
            inert={!showFilters}
          >
            <div className="min-h-0 overflow-hidden">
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
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
          {permissionsError || accessDenied ? (
            <EmptyState
              text={
                permissionsError
                  ? locale.pages.authorizationAdmin.loadError
                  : locale.pages.authorizationAdmin.denied
              }
              icon={<Database />}
            />
          ) : (
            <DataSourceList
              currentItems={currentItems}
              isLoading={permissionsLoading || dataSourcesLoading || isInitialLoading}
              noData={noData}
              noFilteredData={noFilteredData}
              pageDataSources={pageDataSources}
              commonTexts={common}
              statusConfig={statusConfig}
              onCardClick={canRead || canUpdate || canSync ? handleEditDataSource : undefined}
              onEdit={handleEditDataSource}
              onDelete={handleDeleteClick}
              canEdit={canUpdate}
              canDelete={canDelete}
            />
          )}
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

      <Suspense fallback={null}>
        <DataSourceModal
          key={`${modalMode}-${selectedDataSourceId ?? 'new'}-${initialSyncRunId ?? 'current'}`}
          mode={modalMode}
          dataSourceId={selectedDataSourceId}
          initialSyncRunId={initialSyncRunId}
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
