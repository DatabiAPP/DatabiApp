'use client';

import { useState } from 'react';
import { SeccionTitleGroup, SeccionSubtitleTitleGroup } from '@/components/seccionTitleGroups';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { getLocaleTexts } from '@/i18n';
import { getStatusConfig } from '@/config/pagesSchema';
import { mockDataSources } from '@/mockups/dataSources';
import { AddDataSourceModal } from '@/components/addDataSourceModal';
import { Database, Box, Search, DatabaseZap, ChevronLeft, ChevronRight, Clock } from 'lucide-react';

export default function DataSourcesPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const locale = getLocaleTexts();
  const pageDataSources = locale.pages.dataSources;
  const common = locale.common;

  const statusConfig = getStatusConfig(pageDataSources.status);

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 mx-2 relative">
      <SeccionTitleGroup title={pageDataSources.title} description={pageDataSources.description} />

      <Card className="flex flex-col gap-4 p-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <SeccionSubtitleTitleGroup title={pageDataSources.subtitle} Icon={Database} />
          <button
            className="hidden sm:flex btn-primary px-4 py-2 items-center justify-center gap-2 whitespace-nowrap"
            aria-label={pageDataSources.addButton}
            onClick={() => setIsModalOpen(true)}
          >
            <DatabaseZap className="h-4 w-4" aria-hidden="true" />
            {pageDataSources.addButtonShort}
          </button>
        </div>

        <div className="relative">
          <Search
            className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            placeholder={pageDataSources.searchPlaceholder}
            className="pl-9"
            aria-label={pageDataSources.ariaLabels.search}
          />
        </div>

        <div className="flex flex-col gap-2 my-3">
          {mockDataSources.map((source) => {
            const StatusIcon = statusConfig[source.status].icon;
            return (
              <Card
                key={source.id}
                className="w-full flex flex-col shadow-none p-2 m-0 transition-all duration-[180ms] ease-[cubic-bezier(0.4,0,0.2,1)] hover:bg-muted/50 active:scale-[0.99] cursor-pointer overflow-hidden"
                role="article"
                aria-label={`${pageDataSources.ariaLabels.dataSource}: ${source.name}`}
              >
                <CardContent className="p-0 m-0">
                  <div className="flex items-stretch flex-1">
                    <div
                      className={`w-8 self-stretch -ml-2 -my-2 rounded-l-md flex items-center justify-center flex-shrink-0 mr-4 ${
                        statusConfig[source.status].bgColor
                      }`}
                      role="status"
                      aria-label={`${pageDataSources.ariaLabels.status}: ${
                        statusConfig[source.status].label
                      }`}
                    >
                      <StatusIcon
                        className={`h-4 w-4 ${statusConfig[source.status].iconColor}`}
                        aria-hidden="true"
                      />
                    </div>

                    <div className="flex flex-row items-center sm:flex-wrap flex-1 min-w-0">
                      <div className="flex-grow min-w-0 mr-4">
                        <p className="font-normal truncate text-sm">{source.name}</p>
                        <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                          <Box className="h-3 w-3" aria-hidden="true" />
                          {source.type}
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          <time dateTime={source.lastSync}>{source.lastSync}</time>
                        </p>
                      </div>
                      <div
                        className={`w-4 self-stretch -mr-2 -my-2 rounded-r-md flex items-center justify-center flex-shrink-0 ${
                          statusConfig[source.status].bgColor
                        }`}
                        aria-hidden="true"
                      ></div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Paginación */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t">
          <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
            {pageDataSources.pagination.showing
              .replace('{start}', '1')
              .replace('{end}', mockDataSources.length.toString())
              .replace('{total}', mockDataSources.length.toString())}
          </p>

          <nav
            aria-label={pageDataSources.pagination.ariaLabel}
            className="flex items-center gap-2 w-full sm:w-auto"
          >
            <Button
              variant="outline"
              size="sm"
              disabled
              className="h-8 flex-1 sm:flex-initial"
              aria-label={pageDataSources.pagination.previous}
              aria-disabled="true"
            >
              <ChevronLeft className="h-4 w-4 mr-1" aria-hidden="true" />
              {common.previous}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled
              className="h-8 flex-1 sm:flex-initial"
              aria-label={pageDataSources.pagination.next}
              aria-disabled="true"
            >
              {common.next}
              <ChevronRight className="h-4 w-4 ml-1" aria-hidden="true" />
            </Button>
          </nav>
        </div>
      </Card>

      {/* Botón flotante para móvil */}
      <button
        className="sm:hidden fixed bottom-6 right-6 btn-fab h-14 w-14 flex items-center justify-center shadow-lg"
        aria-label={pageDataSources.addButton}
        onClick={() => setIsModalOpen(true)}
      >
        <DatabaseZap className="h-6 w-6" aria-hidden="true" />
      </button>

      {/* Modal */}
      <AddDataSourceModal open={isModalOpen} onOpenChange={setIsModalOpen} />
    </div>
  );
}
