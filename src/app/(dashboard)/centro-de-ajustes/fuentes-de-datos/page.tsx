'use client';

import { useState } from 'react';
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
import { getStatusConfig } from '@/config/pagesSchema';
import { mockDataSources } from '@/mockups/dataSources';
import { AddDataSourceModal } from '@/components/addDataSourceModal';
import { Database, DatabaseZap, Filter, FilterX } from 'lucide-react';

export default function DataSourcesPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [showFilters, setShowFilters] = useState(false);
  const itemsPerPage = 5;

  const locale = getLocaleTexts();
  const pageDataSources = locale.pages.dataSources;
  const common = locale.common;

  const statusConfig = getStatusConfig(pageDataSources.status);

  const uniqueSources = Array.from(new Set(mockDataSources.map((source) => source.type)));
  const uniqueStatuses = Array.from(new Set(mockDataSources.map((source) => source.status)));

  const filteredSources = mockDataSources.filter((source) => {
    const matchesSearch = source.name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || source.status === statusFilter;
    const matchesSource = sourceFilter === 'all' || source.type === sourceFilter;
    return matchesSearch && matchesStatus && matchesSource;
  });

  const totalItems = filteredSources.length;
  const totalPages = Math.ceil(totalItems / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = Math.min(startIndex + itemsPerPage, totalItems);
  const currentItems = filteredSources.slice(startIndex, endIndex);

  const hasActiveFilters = statusFilter !== 'all' || sourceFilter !== 'all' || searchQuery !== '';

  const handleResetFilters = () => {
    setStatusFilter('all');
    setSourceFilter('all');
    setSearchQuery('');
    setCurrentPage(1);
  };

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
              onChange={(value) => {
                setSearchQuery(value);
                setCurrentPage(1);
              }}
              className="flex-1"
            />

            <Button
              variant="outline"
              size="sm"
              className="lg:hidden w-9 h-9 p-0 flex-shrink-0"
              onClick={() => setShowFilters(!showFilters)}
              aria-label={showFilters ? pageDataSources.hideFilters : pageDataSources.showFilters}
            >
              <Filter className="icon-sm" />
            </Button>

            <Button
              variant="outline"
              size="sm"
              className="w-9 h-9 p-0 flex-shrink-0"
              onClick={handleResetFilters}
              disabled={!hasActiveFilters}
              aria-label={pageDataSources.resetFilters}
            >
              <FilterX className="icon-sm" />
            </Button>

            <div className="hidden lg:block lg:w-[180px] lg:flex-shrink-0">
              <Select
                value={statusFilter}
                onValueChange={(value) => {
                  setStatusFilter(value);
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
                  {uniqueStatuses.map((status) => (
                    <SelectItem key={status} value={status}>
                      {pageDataSources.status[status as keyof typeof pageDataSources.status]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="hidden lg:block lg:w-[180px] lg:flex-shrink-0">
              <Select
                value={sourceFilter}
                onValueChange={(value) => {
                  setSourceFilter(value);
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
                  {uniqueSources.map((source) => (
                    <SelectItem key={source} value={source}>
                      {source}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {showFilters && (
            <div className="flex flex-col gap-3 lg:hidden animate-in fade-in slide-in-from-top-2 duration-300">
              <Select
                value={statusFilter}
                onValueChange={(value) => {
                  setStatusFilter(value);
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger className="w-full" aria-label={pageDataSources.filterByStatus}>
                  <SelectValue placeholder={pageDataSources.filterByStatus} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{pageDataSources.allStatuses}</SelectItem>
                  {uniqueStatuses.map((status) => (
                    <SelectItem key={status} value={status}>
                      {pageDataSources.status[status as keyof typeof pageDataSources.status]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={sourceFilter}
                onValueChange={(value) => {
                  setSourceFilter(value);
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger className="w-full" aria-label={pageDataSources.filterBySource}>
                  <SelectValue placeholder={pageDataSources.filterBySource} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{pageDataSources.allSources}</SelectItem>
                  {uniqueSources.map((source) => (
                    <SelectItem key={source} value={source}>
                      {source}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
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
            <div className="flex items-center justify-center h-[442px]">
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

      <AddDataSourceModal open={isModalOpen} onOpenChange={setIsModalOpen} />
    </div>
  );
}
