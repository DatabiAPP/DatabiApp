'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import React, { Suspense } from 'react';
import { Sliders } from 'lucide-react';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { FloatingActionButton } from '@/components/floatingActionButton';
import { DataPagination } from '@/components/dataPagination';
import { getLocaleTexts } from '@/i18n';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { selectSelectedCompanyId } from '@/store/authSlice';
import { useFilteredData } from '@/hooks/useFilteredData';
import { useDynamicPageSize } from '@/hooks/useDynamicPageSize';
import { useDeleteParameter } from '@/hooks/useDeleteParameter';
import {
  fetchParameters,
  selectAllParameters,
  selectParametersLoading,
  selectParametersError,
} from '@/store/parameterSlice';
import { fetchDataSources, selectNormalizedDataSources } from '@/store/dataSourceSlice';
import { getParameterStatusConfig } from '@/config/pagesSchema';
import { ParameterList } from '@/components/parameters/ParameterList';
import { ParameterHeader } from '@/components/parameters/ParameterHeader';
import { ParameterFilters } from '@/components/parameters/ParameterFilters';
import { ParameterMobileFilters } from '@/components/parameters/ParameterMobileFilters';
import ConfirmModal from '@/components/appModals/ConfirmModal';
import { ParameterModalMode } from '@/types/parameterModal';
import type { VirtualParam } from '@ikxvxn/databi-sharedtypes';
import type { VirtualParameterStatus } from '@ikxvxn/databi-sharedtypes';

const ParameterModal = React.lazy(() => import('@/components/appModals/ParameterModal'));

export default function ParametrosPage() {
  const locale = getLocaleTexts();
  const page = locale.pages.parameters;
  const common = locale.common;
  const dispatch = useAppDispatch();
  const selectedCompanyId = useAppSelector(selectSelectedCompanyId);

  const parameters = useAppSelector(selectAllParameters);
  const loading = useAppSelector(selectParametersLoading);
  const error = useAppSelector(selectParametersError);
  const dataSources = useAppSelector(selectNormalizedDataSources);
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

  const { pageSize, containerRef } = useDynamicPageSize({ rowHeight: 86 });

  // Cargar fuentes de datos al montar
  useEffect(() => {
    if (!selectedCompanyId) return;
    dispatch(fetchDataSources(selectedCompanyId));
  }, [dispatch, selectedCompanyId]);

  // Cargar parámetros cuando las fuentes estén disponibles
  useEffect(() => {
    if (dataSources.length > 0) {
      dispatch(fetchParameters(dataSources.map((ds) => ds.id)));
    }
  }, [dispatch, dataSources.length]);

  // Mapa externalDbId → nombre para las cards
  const dataSourceNames = useMemo(
    () => Object.fromEntries(dataSources.map((ds) => [ds.id, ds.name])),
    [dataSources]
  );

  // Enriquecer parámetros con nombre de fuente para que la búsqueda los encuentre
  const enrichedParameters = useMemo(
    () =>
      parameters.map((param) => ({
        ...param,
        externalDbName: dataSourceNames[param.externalDbId] || param.externalDbId,
      })),
    [parameters, dataSourceNames]
  );

  const filterConfigs: { attribute: keyof VirtualParam; allLabel: string }[] = [
    { attribute: 'status', allLabel: page.allStatuses },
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
    enrichedParameters as VirtualParam[],
    filterConfigs,
    { status: '' },
    '',
    pageSize
  );

  const statusConfig = getParameterStatusConfig(
    page.status as Record<VirtualParameterStatus, string>
  );

  const hasActiveFilters = Boolean(filters.status) || String(searchQuery).trim() !== '';
  const noData = parameters.length === 0;
  const noFilteredData = currentItems.length === 0;
  const isDisabled = Boolean(noData || error);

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

  const statusAllLabel = '__all__';

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 mx-2 relative">
      <SeccionTitleGroup title={page.title} description={page.description} />

      <Card className="flex flex-1 flex-col gap-4 p-4 min-h-0">
        <ParameterHeader
          subtitle={page.subtitle}
          addButtonShort={page.addButtonShort}
          addButtonAria={page.addButton}
          onAdd={handleAdd}
        />

        <div className="flex flex-col gap-3">
          <ParameterFilters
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
            pageParameters={page}
            clearAriaLabel={common.ariaLabels.clearSearch}
            statusAllLabel={statusAllLabel}
          />

          <div
            className={`overflow-hidden transition-all duration-500 lg:hidden ${
              showFilters ? 'max-h-[80px] opacity-100 mb-0' : 'max-h-0 opacity-0 -mb-2'
            }`}
          >
            <ParameterMobileFilters
              filters={filters}
              filterOptions={filterOptions}
              setFilters={setFilters}
              setCurrentPage={setCurrentPage}
              isDisabled={isDisabled}
              pageParameters={page}
              statusAllLabel={statusAllLabel}
            />
          </div>
        </div>

        {/* Lista */}
        <div ref={containerRef} className="flex flex-1 flex-col min-h-0 overflow-auto">
          <ParameterList
            items={currentItems}
            loading={loading}
            error={error}
            noDataText={page.noParameters}
            noFilteredText={page.noFilteredParameters}
            statusConfig={statusConfig}
            dataSourceNames={dataSourceNames}
            skeletonCount={pageSize}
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
