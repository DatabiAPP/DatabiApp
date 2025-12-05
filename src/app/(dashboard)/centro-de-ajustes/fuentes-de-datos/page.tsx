'use client';

import { useState, useEffect } from 'react';
import { useFilteredData } from '@/hooks/useFilteredData';
import { SeccionTitleGroup, SeccionSubtitleTitleGroup } from '@/components/seccionTitleGroups';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SearchInput } from '@/components/searchInput';
import { DataSourceCard } from '@/components/dataSourceCard';
import { FloatingActionButton } from '@/components/floatingActionButton';
import { DataPagination } from '@/components/dataPagination';
import { getLocaleTexts } from '@/i18n';
import { getStatusConfig, DataSource } from '@/config/pagesSchema';
import { mockDataSources } from '@/mockups/dataSources';
import React, { Suspense } from 'react';
const AddDataSourceModal = React.lazy(() => import('@/components/addDataSourceModal'));
import { Database, DatabaseZap, FilterX, FunnelPlus, SearchX } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

function getFilterButtonClass(
  isActive: boolean,
  isDisabled: boolean = false,
  danger: boolean = false
) {
  if (isDisabled) return 'btn-filter-base btn-disabled';
  if (danger) return 'btn-filter-base btn-danger';
  return `btn-filter-base ${isActive ? 'btn-active' : 'btn-inactive'}`;
}

export default function DataSourcesPage() {
  const locale = getLocaleTexts();
  const pageDataSources = locale.pages.dataSources;
  const [isModalOpen, setIsModalOpen] = useState(false);
  const itemsPerPage = 5;

  const common = locale.common;

  const filterConfigs: { attribute: keyof DataSource; allLabel: string }[] = [
    {
      attribute: 'status',
      allLabel: pageDataSources.allStatuses,
    },
    {
      attribute: 'type',
      allLabel: pageDataSources.allSources,
    },
  ];

  // Hook de filtros y búsqueda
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
    mockDataSources,
    filterConfigs,
    { status: 'all', type: 'all' },
    '',
    itemsPerPage
  );
  const [showFilters, setShowFilters] = useState(false);

  const statusConfig = getStatusConfig(pageDataSources.status);

  const hasActiveFilters = Object.values(filters).some((v) => v !== 'all') || searchQuery !== '';

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 mx-2 relative">
      <SeccionTitleGroup title={pageDataSources.title} description={pageDataSources.description} />

      <Card className="flex flex-col gap-4 p-4">
        <div className="header-row">
          <SeccionSubtitleTitleGroup title={pageDataSources.subtitle} Icon={Database} />
          <Button
            variant="default"
            className="hidden sm:flex btn-primary gap-2"
            aria-label={pageDataSources.addButton}
            onClick={() => setIsModalOpen(true)}
          >
            <DatabaseZap className="icon-sm" aria-hidden="true" />
            {pageDataSources.addButtonShort}
          </Button>
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex flex-row gap-3">
            <SearchInput
              placeholder={pageDataSources.searchPlaceholder}
              ariaLabel={pageDataSources.ariaLabels.search}
              clearAriaLabel={common.ariaLabels.clearSearch}
              value={searchQuery ?? ''}
              onChange={(value) => {
                setSearchQuery(value);
                setCurrentPage(1);
              }}
              className="flex-1"
            />

            <div className="hidden lg:block lg:w-[180px] lg:flex-shrink-0">
              <Select
                value={filters.status}
                onValueChange={(value) => {
                  setFilters((prev) => ({ ...prev, status: value }));
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger
                  className="w-full overflow-hidden"
                  aria-label={pageDataSources.filterByStatus}
                >
                  <SelectValue placeholder={pageDataSources.filterByStatus} className="truncate" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{pageDataSources.allStatuses}</SelectItem>
                  {filterOptions.status.map((status) => (
                    <SelectItem key={status} value={status}>
                      {pageDataSources.status[status as keyof typeof pageDataSources.status] ??
                        status}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="hidden lg:block lg:w-[180px] lg:flex-shrink-0">
              <Select
                value={filters.type}
                onValueChange={(value) => {
                  setFilters((prev) => ({ ...prev, type: value }));
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger
                  className="w-full overflow-hidden"
                  aria-label={pageDataSources.filterBySource}
                >
                  <SelectValue placeholder={pageDataSources.filterBySource} className="truncate" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{pageDataSources.allSources}</SelectItem>
                  {filterOptions.type.map((source) => (
                    <SelectItem key={source} value={source}>
                      {source}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Button
              variant="outline"
              size="sm"
              className={`lg:hidden ${getFilterButtonClass(showFilters)}`}
              onClick={() => setShowFilters(!showFilters)}
              aria-label={showFilters ? pageDataSources.hideFilters : pageDataSources.showFilters}
            >
              <FunnelPlus className="icon-sm" />
            </Button>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className={getFilterButtonClass(
                    hasActiveFilters,
                    !hasActiveFilters,
                    hasActiveFilters
                  )}
                  onClick={resetFilters}
                  disabled={!hasActiveFilters}
                  aria-label={pageDataSources.resetFilters}
                >
                  <FilterX className="icon-sm" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top">{pageDataSources.resetFilters}</TooltipContent>
            </Tooltip>
          </div>

          <div
            className={`overflow-hidden transition-all duration-500 lg:hidden ${
              showFilters ? 'max-h-[120px] opacity-100 mb-0' : 'max-h-0 opacity-0 -mb-2'
            }`}
          >
            <div className="flex flex-col gap-3">
              <Select
                value={filters.status}
                onValueChange={(value) => {
                  setFilters((prev) => ({ ...prev, status: value }));
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger className="w-full" aria-label={pageDataSources.filterByStatus}>
                  <SelectValue placeholder={pageDataSources.filterByStatus} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{pageDataSources.allStatuses}</SelectItem>
                  {filterOptions.status.map((status) => (
                    <SelectItem key={status} value={status}>
                      {pageDataSources.status[status as keyof typeof pageDataSources.status] ??
                        status}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={filters.type}
                onValueChange={(value) => {
                  setFilters((prev) => ({ ...prev, type: value }));
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger className="w-full" aria-label={pageDataSources.filterBySource}>
                  <SelectValue placeholder={pageDataSources.filterBySource} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{pageDataSources.allSources}</SelectItem>
                  {filterOptions.type.map((source) => (
                    <SelectItem key={source} value={source}>
                      {source}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2 min-h-[405px]">
          {currentItems.length > 0 ? (
            currentItems.map((source) => (
              <DataSourceCard
                key={source.id}
                source={source}
                statusConfig={statusConfig[source.status]}
                ariaLabels={pageDataSources.ariaLabels}
              />
            ))
          ) : (
            <div className="flex flex-col items-center justify-center min-h-full gap-2">
              <SearchX
                className="w-8 h-8 text-muted-foreground mb-2 icon-impact-animate"
                aria-hidden="true"
              />
              <p className="text-sm text-muted-foreground text-center">
                {pageDataSources.noResults}
              </p>
            </div>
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
          disabled={totalItems === 0}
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
