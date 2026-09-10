'use client';

import { useState, useMemo, useCallback } from 'react';
import React, { Suspense } from 'react';
import { Sliders } from 'lucide-react';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { FloatingActionButton } from '@/components/floatingActionButton';
import { DataPagination } from '@/components/dataPagination';
import { getLocaleTexts } from '@/i18n';
import { useAppSelector } from '@/hooks/useStore';
import { useFilteredData } from '@/hooks/useFilteredData';
import { useDeleteParameter } from '@/hooks/useDeleteParameter';
import {
  selectAllParameters,
  selectParametersLoading,
  selectParametersError,
} from '@/store/parameterSlice';
import { selectNormalizedDataSources } from '@/store/dataSourceSlice';
import { getParameterStatusConfig } from '@/config/pagesSchema';
import { ParameterList } from '@/components/parameters/ParameterList';
import { ParameterFilters } from '@/components/parameters/ParameterFilters';
import { ParameterMobileFilters } from '@/components/parameters/ParameterMobileFilters';
import ConfirmModal from '@/components/appModals/ConfirmModal';
import { ParameterModalMode } from '@/types/parameterModal';
import { ActionButton } from '@/components/ui/action-button';
import { getParameterPresentation } from '@/i18n/sourceAliases';
import { useParameterDataSync } from '@/hooks/useParameterDataSync';
import type { VirtualParameterStatus } from '@ikxvxn/databi-sharedtypes';

const ParameterModal = React.lazy(() => import('@/components/appModals/ParameterModal'));

// Listados generales paginan de a 50 en vez de ajustarse al alto del viewport
const ITEMS_PER_PAGE = 50;
const SKELETON_COUNT = 8;

export default function ParametrosPage() {
  const locale = getLocaleTexts();
  const page = locale.pages.parameters;
  const common = locale.common;
  const parameters = useAppSelector(selectAllParameters);
  const loading = useAppSelector(selectParametersLoading);
  const error = useAppSelector(selectParametersError);
  const dataSources = useAppSelector(selectNormalizedDataSources);
  const selectedCompanyId = useAppSelector((state) => state.auth.selectedCompanyId);
  const loadedCompanyId = useAppSelector((state) => state.dataSources.loadedCompanyId);
  const dataSourcesLoadedAt = useAppSelector((state) => state.dataSources.loadedAt);
  const dataSourcesError = useAppSelector((state) => state.dataSources.error);
  const parametersLoadedAt = useAppSelector((state) => state.parameter.loadedAt);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<ParameterModalMode>(ParameterModalMode.Create);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);

  const editingParam = useMemo(
    () => parameters.find((p) => p.id === editingId),
    [parameters, editingId]
  );
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [toDeleteId, setToDeleteId] = useState<string | undefined>(undefined);
  const [showFilters, setShowFilters] = useState(false);

  const { remove: removeParameter } = useDeleteParameter();
  useParameterDataSync();

  // Mapa externalDbId → nombre para las cards
  const dataSourceNames = useMemo(
    () => Object.fromEntries(dataSources.map((ds) => [ds.id, ds.name])),
    [dataSources]
  );
  const dataSourceOrigins = useMemo(
    () => Object.fromEntries(dataSources.map((ds) => [ds.id, ds.typeOfOrigin])),
    [dataSources]
  );

  // Enriquecer parámetros con nombre de fuente y aliases para filtros y búsqueda.
  const enrichedParameters = useMemo(
    () =>
      parameters.map((param) => ({
        ...param,
        externalDbName: dataSourceNames[param.externalDbId] || param.externalDbId,
        ...getParameterPresentation(
          dataSourceOrigins[param.externalDbId],
          param.tableName,
          param.name
        ),
      })),
    [parameters, dataSourceNames, dataSourceOrigins]
  );

  const tableOptionLabels = useMemo(
    () => Object.fromEntries(enrichedParameters.map((param) => [param.tableName, param.table])),
    [enrichedParameters]
  );

  const filterConfigs: {
    attribute: 'status' | 'externalDbName' | 'tableName';
    allLabel: string;
  }[] = [
    { attribute: 'status', allLabel: page.allStatuses },
    { attribute: 'externalDbName', allLabel: page.allSourceNames },
    { attribute: 'tableName', allLabel: page.allTables },
  ];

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
    enrichedParameters,
    filterConfigs,
    { status: '', externalDbName: '', tableName: '' },
    '',
    ITEMS_PER_PAGE
  );

  const statusConfig = getParameterStatusConfig(
    page.status as Record<VirtualParameterStatus, string>
  );

  const hasActiveFilters = Object.values(filters).some(Boolean) || String(searchQuery).trim() !== '';
  const dataSourcesReady =
    Boolean(selectedCompanyId) &&
    loadedCompanyId === selectedCompanyId &&
    dataSourcesLoadedAt !== null;
  const isInitialLoading =
    !error &&
    !dataSourcesError &&
    (!dataSourcesReady || (dataSources.length > 0 && parametersLoadedAt === null));
  const listError = error ?? dataSourcesError;
  const noData = parameters.length === 0 && !isInitialLoading;
  const noFilteredData = currentItems.length === 0;
  const isDisabled = Boolean((noData && !isInitialLoading) || listError);

  const handleAdd = () => {
    setModalMode(ParameterModalMode.Create);
    setEditingId(undefined);
    setIsModalOpen(true);
  };

  const handleEdit = useCallback((id: string) => {
    setModalMode(ParameterModalMode.Edit);
    setEditingId(id);
    setIsModalOpen(true);
  }, []);

  const handleDeleteRequest = useCallback((id: string) => {
    setToDeleteId(id);
    setIsDeleteConfirmOpen(true);
  }, []);

  const handleDeleteConfirm = useCallback(async () => {
    if (!toDeleteId) return;
    setIsDeleteConfirmOpen(false);
    await removeParameter(toDeleteId);
    setToDeleteId(undefined);
  }, [toDeleteId, removeParameter]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 p-4 mx-2 relative">
      <SeccionTitleGroup
        title={page.title}
        description={page.description}
        Icon={Sliders}
        action={
          <ActionButton
            variant="primary"
            icon={<Sliders />}
            onClick={handleAdd}
            aria-label={page.addButton}
          >
            {page.addButtonShort}
          </ActionButton>
        }
      />

      <Card className="flex flex-1 flex-col gap-4 p-4 min-h-0">
        <div className="flex flex-col gap-3">
          <ParameterFilters
            filters={filters}
            filterOptions={filterOptions}
            tableOptionLabels={tableOptionLabels}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            setFilters={setFilters}
            setCurrentPage={setCurrentPage}
            showFilters={showFilters}
            setShowFilters={setShowFilters}
            hasActiveFilters={hasActiveFilters}
            resetFilters={resetFilters}
            isDisabled={isDisabled}
            pageParameters={page}
            clearAriaLabel={common.ariaLabels.clearSearch}
          />

          <div
            className={`overflow-hidden transition-all duration-500 lg:hidden ${
              showFilters ? 'max-h-[280px] opacity-100 mb-0' : 'max-h-0 opacity-0 -mb-2'
            }`}
          >
            <ParameterMobileFilters
              filters={filters}
              filterOptions={filterOptions}
              setFilters={setFilters}
              setCurrentPage={setCurrentPage}
              isDisabled={isDisabled}
              pageParameters={page}
              tableOptionLabels={tableOptionLabels}
            />
          </div>
        </div>

        {/* Lista */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
          <ParameterList
            items={currentItems}
            loading={loading || isInitialLoading}
            error={listError}
            noDataText={page.noParameters}
            noFilteredText={page.noFilteredParameters}
            statusConfig={statusConfig}
            dataSourceNames={dataSourceNames}
            dataSourceOrigins={dataSourceOrigins}
            skeletonCount={SKELETON_COUNT}
            ariaLabels={page.ariaLabels}
            noData={noData}
            noFilteredData={noFilteredData}
            onEdit={handleEdit}
            onDelete={handleDeleteRequest}
          />
        </div>

        <Separator />

        <DataPagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          ariaLabel={common.ariaLabels.goToPage}
          previousText={common.previous}
          nextText={common.next}
          goToPageText={common.ariaLabels.goToPage}
        />
      </Card>

      {/* Botón flotante (mobile) */}
      <FloatingActionButton
        onClick={handleAdd}
        icon={Sliders}
        ariaLabel={page.addButton}
        className="sm:hidden"
      />

      {/* Modal de creación/edición */}
      <Suspense fallback={null}>
        <ParameterModal
          mode={modalMode}
          parameterId={editingId}
          parameterData={editingParam}
          open={isModalOpen}
          onOpenChange={setIsModalOpen}
        />
      </Suspense>

      {/* Modal de confirmación de eliminación */}
      <ConfirmModal
        open={isDeleteConfirmOpen}
        onOpenChange={setIsDeleteConfirmOpen}
        onConfirm={handleDeleteConfirm}
        title={`Eliminar parámetro enriquecido`}
        description={common.confirmModal.deleteDescription}
      />
    </div>
  );
}
