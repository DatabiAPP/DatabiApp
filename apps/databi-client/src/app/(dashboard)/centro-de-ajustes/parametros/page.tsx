'use client';

import { useState, useMemo } from 'react';
import React, { Suspense } from 'react';
import { Sliders } from 'lucide-react';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { ActionButton } from '@/components/ui/action-button';
import { DataPagination } from '@/components/dataPagination';
import { getLocaleTexts } from '@/i18n';
import { useAppSelector } from '@/hooks/useStore';
import { useCompanyPermissions } from '@/hooks/useCompanyPermissions';
import { selectCurrentCompanyId } from '@/store/authSlice';
import { EmptyState } from '@/components/emptyState';
import { useFilteredData } from '@/hooks/useFilteredData';
import { usePagination } from '@/hooks/usePagination';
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
import { getParameterPresentation } from '@/i18n/sourceAliases';
import { useParameterDataSync } from '@/hooks/useParameterDataSync';
import type { VirtualParameterStatus } from '@ikxvxn/databi-sharedtypes';
import { PARAMETERS_PAGE_SIZE } from '@/config/listPageSizes';
import { groupParameters } from '@/components/parameters/parameterGrouping';

const ParameterModal = React.lazy(() => import('@/components/appModals/ParameterModal'));

export default function ParametrosPage() {
  const locale = getLocaleTexts();
  const page = locale.pages.parameters;
  const common = locale.common;
  const parameters = useAppSelector(selectAllParameters);
  const loading = useAppSelector(selectParametersLoading);
  const error = useAppSelector(selectParametersError);
  const dataSources = useAppSelector(selectNormalizedDataSources);
  const selectedCompanyId = useAppSelector(selectCurrentCompanyId);
  const loadedCompanyId = useAppSelector((state) => state.dataSources.loadedCompanyId);
  const dataSourcesLoadedAt = useAppSelector((state) => state.dataSources.loadedAt);
  const dataSourcesError = useAppSelector((state) => state.dataSources.error);
  const parametersLoadedAt = useAppSelector((state) => state.parameter.loadedAt);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const { status: permissionsStatus, hasPermission } = useCompanyPermissions();
  const permissionsLoading = permissionsStatus === 'idle' || permissionsStatus === 'loading';
  const permissionsReady = permissionsStatus === 'ready';
  const canRead = permissionsReady && hasPermission('virtual_parameter', 'read');
  const canCreate = permissionsReady && hasPermission('virtual_parameter', 'create');
  const accessDenied = permissionsReady && !canRead;
  const permissionsError = permissionsStatus === 'error';

  useParameterDataSync({ enabled: canRead });

  // Mapa externalDbId → nombre para las cards
  const dataSourceNames = useMemo(
    () => Object.fromEntries(dataSources.map((ds) => [ds.id, ds.name])),
    [dataSources]
  );
  const dataSourceCreatedAt = useMemo(
    () => Object.fromEntries(dataSources.map((ds) => [ds.id, ds.createdAt ?? undefined])),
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

  const filterConfigs = useMemo<
    {
      attribute: 'status' | 'externalDbName' | 'tableName';
      allLabel: string;
    }[]
  >(
    () => [
      { attribute: 'status', allLabel: page.allStatuses },
      { attribute: 'externalDbName', allLabel: page.allSourceNames },
      { attribute: 'tableName', allLabel: page.allTables },
    ],
    [page.allSourceNames, page.allStatuses, page.allTables]
  );
  const initialFilters = useMemo(
    () => ({ status: '', externalDbName: '', tableName: '' }),
    []
  );

  const {
    filters,
    setFilters,
    filterOptions,
    searchQuery,
    setSearchQuery,
    filteredData,
    resetFilters,
  } = useFilteredData(
    enrichedParameters,
    filterConfigs,
    initialFilters,
    '',
    0
  );

  const allGroups = useMemo(
    () => groupParameters(filteredData, dataSourceNames, dataSourceCreatedAt, dataSourceOrigins),
    [filteredData, dataSourceNames, dataSourceCreatedAt, dataSourceOrigins]
  );
  const {
    currentPage: groupPage,
    setCurrentPage,
    totalPages,
    pageSlice,
  } = usePagination(allGroups.length, PARAMETERS_PAGE_SIZE);
  const groups = useMemo(
    () => allGroups.slice(pageSlice.start, pageSlice.end),
    [allGroups, pageSlice.end, pageSlice.start]
  );

  const statusConfig = useMemo(
    () => getParameterStatusConfig(page.status as Record<VirtualParameterStatus, string>),
    [page.status]
  );

  const hasActiveFilters =
    Object.values(filters).some(Boolean) || String(searchQuery).trim() !== '';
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
  const noFilteredData = filteredData.length === 0;
  const isDisabled = Boolean(
    permissionsLoading || accessDenied || permissionsError || (noData && !isInitialLoading) || listError
  );

  const handleAdd = () => {
    if (!canCreate) return;
    setIsModalOpen(true);
  };

  return (
    <div className="relative flex min-h-0 flex-1 flex-col gap-4 p-4 pb-20 md:pb-4">
      <SeccionTitleGroup
        title={page.title}
        description={page.description}
        Icon={Sliders}
        action={
          canCreate ? (
            <ActionButton
              responsive
              variant="primary"
              icon={<Sliders />}
              onClick={handleAdd}
              aria-label={page.addButton}
            >
              {page.addButtonShort}
            </ActionButton>
          ) : undefined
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
            className="expandable-list-content lg:hidden"
            data-state={showFilters ? 'open' : 'closed'}
            aria-hidden={!showFilters}
            inert={!showFilters}
          >
            <div className="min-h-0 overflow-hidden">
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
        </div>

        {/* Lista */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
          {permissionsError || accessDenied ? (
            <EmptyState
              text={
                permissionsError
                  ? locale.pages.authorizationAdmin.loadError
                  : locale.pages.authorizationAdmin.denied
              }
              icon={<Sliders />}
            />
          ) : (
            <ParameterList
              groups={groups}
              loading={permissionsLoading || loading || isInitialLoading}
              error={listError}
              noDataText={page.noParameters}
              noFilteredText={page.noFilteredParameters}
              statusConfig={statusConfig}
              noData={noData}
              noFilteredData={noFilteredData}
            />
          )}
        </div>

        <Separator />

        <DataPagination
          currentPage={groupPage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          disabled={isDisabled}
          ariaLabel={common.ariaLabels.goToPage}
          previousText={common.previous}
          nextText={common.next}
          goToPageText={common.ariaLabels.goToPage}
        />
      </Card>

      {/* Modal de creación */}
      <Suspense fallback={null}>
        <ParameterModal open={isModalOpen} onOpenChange={setIsModalOpen} />
      </Suspense>
    </div>
  );
}
