'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Database,
  FileSpreadsheet,
  RefreshCw,
  SearchX,
  Table2,
  Trash2,
} from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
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
import SearchableListModalContent from '@/components/appModals/SearchableListModalContent';
import { FilterSelect } from '@/components/filters/FilterSelect';
import { EmptyState } from '@/components/emptyState';
import { StatItem } from '@/components/statItem';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { getParameterStatusConfig, getParameterTypeIcon } from '@/config/pagesSchema';
import { InlineParameterEditor } from '@/components/parameters/InlineParameterEditor';
import { ExpandableListIcon, ExpandableListItem } from '@/components/expandableListItem';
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

  if (!group) return null;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <SearchableListModalContent
          title={group.tableLabel}
          icon={Table2}
          description={
            <span className="inline-flex min-w-0 max-w-full items-center gap-2 align-middle">
              <Database className="size-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{group.dataSourceName}</span>
            </span>
          }
          search={{
            id: 'parameter-modal-search',
            value: searchQuery,
            onChange: setSearchQuery,
            placeholder: locale.pages.parameters.searchPlaceholder,
            ariaLabel: locale.pages.parameters.ariaLabels.search,
            clearAriaLabel: locale.common.ariaLabels.clearSearch,
          }}
          filters={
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
          }
        >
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
                    const ParameterTypeIcon = getParameterTypeIcon(parameter.parameterType);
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
                      <ExpandableListItem
                        key={parameter.id}
                        id={`parameter-editor-${parameter.id}`}
                        title={presentation.name ?? parameter.name}
                        expanded={expandedParameterId === parameter.id}
                        onExpandedChange={(expanded) => setExpandedParameterId(expanded ? parameter.id : undefined)}
                        icon={
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="inline-flex" aria-label={typeLabel}>
                                <ExpandableListIcon className={typeIconBackground}>
                                <ParameterTypeIcon
                                  className={`size-4 ${typeIconColor}`}
                                  aria-hidden="true"
                                />
                                </ExpandableListIcon>
                              </span>
                            </TooltipTrigger>
                            <TooltipContent side="top">{typeLabel}</TooltipContent>
                          </Tooltip>
                        }
                        description={
                          <>
                              <StatItem
                                inline
                                icon={FileSpreadsheet}
                                iconTooltip={modal.ui.populationMethodLabel}
                              >
                                {populationMethod}
                              </StatItem>
                              <StatItem inline icon={RefreshCw} iconTooltip={modal.ui.syncMethodLabel}>
                                {syncMethod}
                              </StatItem>
                          </>
                        }
                        actions={
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => setDeleteId(parameter.id)}
                                  aria-label={`${locale.pages.parameters.ariaLabels.delete}: ${parameter.name}`}
                                >
                                  <Trash2 className="size-4 text-destructive" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent side="top">
                                {locale.pages.parameters.ariaLabels.delete}
                              </TooltipContent>
                            </Tooltip>
                        }
                      >
                          <InlineParameterEditor parameter={parameter} />
                      </ExpandableListItem>
                    );
                  })}
                </div>
              )}
        </SearchableListModalContent>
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
