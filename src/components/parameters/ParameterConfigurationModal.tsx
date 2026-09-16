'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Database,
  FileSpreadsheet,
  Hash,
  MapPin,
  RefreshCw,
  SearchX,
  Table2,
  Tags,
  Trash2,
  Type,
} from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { getLocaleTexts } from '@/i18n';
import { getParameterPresentation } from '@/i18n/sourceAliases';
import { useDeleteParameter } from '@/hooks/useDeleteParameter';
import ConfirmModal from '@/components/appModals/ConfirmModal';
import {
  VirtualPopulationMethodEnum,
  VirtualSyncMethodEnum,
  type VirtualParam,
} from '@ikxvxn/databi-sharedtypes';
import { SearchInput } from '@/components/searchInput';
import { FilterSelect } from '@/components/filters/FilterSelect';
import { EmptyState } from '@/components/emptyState';
import { StatItem } from '@/components/statItem';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { getParameterStatusConfig } from '@/config/pagesSchema';
import { InlineParameterEditor } from '@/components/parameters/InlineParameterEditor';
import type { ParameterGroup } from '@/components/parameters/parameterGrouping';
import { toEnumKey } from '@/lib/utils';

interface ParameterConfigurationModalProps {
  group: ParameterGroup | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ParameterConfigurationModal({
  group,
  open,
  onOpenChange,
}: ParameterConfigurationModalProps) {
  const locale = getLocaleTexts();
  const modal = locale.pages.parameters.modal;
  const { remove } = useDeleteParameter();
  const [deleteId, setDeleteId] = useState<string>();
  const [expandedParameterId, setExpandedParameterId] = useState<string>();
  const [visibleParameters, setVisibleParameters] = useState<VirtualParam[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  useEffect(() => {
    setVisibleParameters(group?.parameters ?? []);
  }, [group?.parameters]);

  useEffect(() => {
    setSearchQuery('');
    setStatusFilter('');
    setTypeFilter('');
  }, [group?.key, open]);

  useEffect(() => {
    setExpandedParameterId(undefined);
  }, [group?.key, open]);

  const parameterStatusConfig = getParameterStatusConfig(locale.pages.parameters.status);
  const availableStatusOptions = useMemo(
    () =>
      Object.keys(parameterStatusConfig).filter((status) =>
        visibleParameters.some((parameter) => parameter.status === status)
      ),
    [parameterStatusConfig, visibleParameters]
  );
  const availableTypeOptions = useMemo(
    () =>
      Object.keys(locale.pages.parameters.modal.types).filter((type) =>
        visibleParameters.some((parameter) => parameter.parameterType === type)
      ),
    [locale.pages.parameters.modal.types, visibleParameters]
  );

  const sortedParameters = useMemo(
    () =>
      visibleParameters
        .filter((parameter) => {
          const presentation = getParameterPresentation(
            group?.dataSourceOrigin,
            parameter.tableName,
            parameter.name
          );
          const name = presentation.name ?? parameter.name;
          const matchesName = name
            .toLocaleLowerCase()
            .includes(searchQuery.trim().toLocaleLowerCase());
          const matchesStatus = !statusFilter || parameter.status === statusFilter;
          const matchesType = !typeFilter || parameter.parameterType === typeFilter;
          return matchesName && matchesStatus && matchesType;
        })
        .sort((a, b) => a.name.localeCompare(b.name)),
    [group?.dataSourceOrigin, searchQuery, statusFilter, typeFilter, visibleParameters]
  );

  const parameterTypeIcons = {
    category: Tags,
    numeric_continuous: Hash,
    numeric_discrete: Hash,
    geolocation: MapPin,
    text: Type,
  } as const;
  if (!group) return null;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex max-w-4xl min-h-[90vh] max-h-[90vh] flex-col overflow-hidden w-[95vw] sm:w-full general-modal-container">
          <DialogHeader>
            <DialogTitle className="sr-only">{group.tableLabel}</DialogTitle>
            <div className="mb-2 mt-4 text-left">
              <div className="flex items-center gap-2">
                <Table2
                  className="h-6 w-6 shrink-0 text-[var(--databi-primary)]"
                  aria-hidden="true"
                />
                <h2 className="text-xl font-bold tracking-tight text-foreground">
                  {group.tableLabel}
                </h2>
              </div>
              <p className="mt-2 flex items-center gap-2 text-base text-muted-foreground">
                <Database className="size-4 shrink-0" aria-hidden="true" />
                {group.dataSourceName}
              </p>
            </div>
          </DialogHeader>
          <div className="flex min-h-0 flex-1 flex-col gap-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex flex-1 flex-col gap-1.5">
                <Label htmlFor="parameter-modal-search">
                  {locale.pages.parameters.ariaLabels.search}
                </Label>
                <SearchInput
                  id="parameter-modal-search"
                  value={searchQuery}
                  onChange={setSearchQuery}
                  placeholder={locale.pages.parameters.searchPlaceholder}
                  ariaLabel={locale.pages.parameters.ariaLabels.search}
                  clearAriaLabel={locale.common.ariaLabels.clearSearch}
                />
              </div>
              <div className="flex w-full flex-col gap-1.5 sm:w-auto">
                <Label>{locale.pages.parameters.filterByCategory}</Label>
                <div className="flex gap-2">
                  <div className="w-48 min-w-0">
                    <FilterSelect
                      value={statusFilter}
                      options={availableStatusOptions}
                      onChange={setStatusFilter}
                      label={locale.pages.parameters.ariaLabels.status}
                      allLabel={locale.pages.parameters.allStatuses}
                      optionLabels={locale.pages.parameters.status}
                    />
                  </div>
                  <div className="w-52 min-w-0">
                    <FilterSelect
                      value={typeFilter}
                      options={availableTypeOptions}
                      onChange={setTypeFilter}
                      label={modal.ui.typeTitle}
                      allLabel={locale.pages.parameters.allTypes}
                      optionLabels={modal.types}
                    />
                  </div>
                </div>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {sortedParameters.length === 0 ? (
                <div className="flex h-full min-h-[16rem] items-center justify-center">
                  <EmptyState
                    text={locale.pages.parameters.noFilteredParameters}
                    icon={<SearchX />}
                  />
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {sortedParameters.map((parameter) => {
                    const presentation = getParameterPresentation(
                      group.dataSourceOrigin,
                      parameter.tableName,
                      parameter.name
                    );
                    const typeLabel =
                      (modal.types as Record<string, string>)[String(parameter.parameterType)] ??
                      String(parameter.parameterType);
                    const typePresentation =
                      parameterTypeIcons[
                        parameter.parameterType as keyof typeof parameterTypeIcons
                      ] ?? parameterTypeIcons.text;
                    const ParameterTypeIcon = typePresentation;
                    const statusPresentation = parameterStatusConfig[parameter.status];
                    const typeIconBackground = statusPresentation?.bgColor ?? 'bg-muted';
                    const typeIconColor = statusPresentation?.iconColor ?? 'text-muted-foreground';
                    const populationMethodKey =
                      typeof parameter.populationMethod === 'number'
                        ? toEnumKey(VirtualPopulationMethodEnum, parameter.populationMethod)
                        : parameter.populationMethod;
                    const populationMethod =
                      (modal.populationMethods as Record<string, string>)[
                        populationMethodKey ?? ''
                      ] ??
                      modal.populationMethods.manual ??
                      String(populationMethodKey);
                    const syncMethodKey =
                      typeof parameter.syncMethod === 'number'
                        ? toEnumKey(VirtualSyncMethodEnum, parameter.syncMethod)
                        : parameter.syncMethod;
                    const syncMethod =
                      (modal.syncMethods as Record<string, string>)[syncMethodKey ?? ''] ??
                      modal.syncMethods.empty;
                    return (
                      <div
                        key={parameter.id}
                        className="no-active-scale cursor-pointer rounded-lg border bg-card px-3 py-1.5 shadow-none transition-colors hover:bg-muted/30"
                        onClick={() =>
                          setExpandedParameterId((current) =>
                            current === parameter.id ? undefined : parameter.id
                          )
                        }
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            setExpandedParameterId((current) =>
                              current === parameter.id ? undefined : parameter.id
                            );
                          }
                        }}
                        role="button"
                        tabIndex={0}
                        aria-expanded={expandedParameterId === parameter.id}
                        aria-controls={`parameter-editor-${parameter.id}`}
                      >
                        <div className="flex min-h-14 items-center">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span
                                className={`inline-flex size-7 shrink-0 items-center justify-center rounded-full ${typeIconBackground}`}
                                aria-label={typeLabel}
                              >
                                <ParameterTypeIcon
                                  className={`size-4 ${typeIconColor}`}
                                  aria-hidden="true"
                                />
                              </span>
                            </TooltipTrigger>
                            <TooltipContent side="top">{typeLabel}</TooltipContent>
                          </Tooltip>
                          <div className="ml-3 min-w-0 flex-1">
                            <h3 className="truncate text-sm font-normal">
                              {presentation.name ?? parameter.name}
                            </h3>
                            <div className="flex flex-wrap items-center gap-2">
                              <StatItem
                                icon={FileSpreadsheet}
                                iconTooltip={modal.ui.populationMethodLabel}
                              >
                                {populationMethod}
                              </StatItem>
                              <StatItem icon={RefreshCw} iconTooltip={modal.ui.syncMethodLabel}>
                                {syncMethod}
                              </StatItem>
                            </div>
                          </div>
                          <div className="mr-2 flex shrink-0 items-center gap-2">
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    setDeleteId(parameter.id);
                                  }}
                                  aria-label={`${locale.pages.parameters.ariaLabels.delete}: ${parameter.name}`}
                                >
                                  <Trash2 className="size-4 text-destructive" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent side="top">
                                {locale.pages.parameters.ariaLabels.delete}
                              </TooltipContent>
                            </Tooltip>
                          </div>
                        </div>
                        <div
                          id={`parameter-editor-${parameter.id}`}
                          className={`overflow-hidden transition-all duration-500 ${
                            expandedParameterId === parameter.id
                              ? 'max-h-[1200px] opacity-100'
                              : 'max-h-0 opacity-0'
                          }`}
                        >
                          <InlineParameterEditor parameter={parameter} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmModal
        open={Boolean(deleteId)}
        onOpenChange={(nextOpen) => !nextOpen && setDeleteId(undefined)}
        onConfirm={async () => {
          if (deleteId) {
            await remove(deleteId);
            setVisibleParameters((current) =>
              current.filter((parameter) => parameter.id !== deleteId)
            );
          }
          setDeleteId(undefined);
        }}
        title={locale.common.confirmModal.title}
        description={locale.common.confirmModal.deleteDescription}
      />
    </>
  );
}
