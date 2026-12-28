'use client';

import { useDeferredValue, useEffect, useId, useMemo, useState } from 'react';
import {
  Database,
  FileSpreadsheet,
  FilterX,
  RefreshCw,
  SearchX,
  Table2,
  Trash2,
} from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { ActionButton } from '@/components/ui/action-button';
import { getLocaleTexts } from '@/i18n';
import { useCompanyPermissions } from '@/hooks/useCompanyPermissions';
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
  const statusSelectId = useId();
  const typeSelectId = useId();
  const { status: permissionsStatus, hasPermission } = useCompanyPermissions();
  const canDeleteParameter =
    permissionsStatus === 'ready' && hasPermission('virtual_parameter', 'delete');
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

  const parameterStatusConfig = useMemo(
    () => getParameterStatusConfig(locale.pages.parameters.status),
    [locale.pages.parameters.status]
  );
  const deferredSearchQuery = useDeferredValue(searchQuery);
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
            .includes(deferredSearchQuery.trim().toLocaleLowerCase());
          const matchesStatus = !statusFilter || parameter.status === statusFilter;
          const matchesType = !typeFilter || parameter.parameterType === typeFilter;
          return matchesName && matchesStatus && matchesType;
        })
        .sort((a, b) => a.name.localeCompare(b.name)),
    [deferredSearchQuery, group?.dataSourceOrigin, statusFilter, typeFilter, visibleParameters]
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
              <Tooltip>
                <TooltipTrigger asChild>
                  <span
                    className="inline-flex shrink-0"
                    aria-label={locale.pages.dataSources.ariaLabels.dataSource}
                  >
                    <Database className="size-4 shrink-0" aria-hidden="true" />
                  </span>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  {locale.pages.dataSources.ariaLabels.dataSource}
                </TooltipContent>
              </Tooltip>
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
            <div className="flex w-full items-end gap-2 sm:w-auto">
              <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:w-44 sm:flex-none">
                <Label htmlFor={statusSelectId}>{locale.pages.parameters.ariaLabels.status}</Label>
                <FilterSelect
                  id={statusSelectId}
                  value={statusFilter}
                  options={availableStatusOptions}
                  onChange={setStatusFilter}
                  label={locale.pages.parameters.ariaLabels.status}
                  allLabel={locale.pages.parameters.allStatuses}
                  optionLabels={locale.pages.parameters.status}
                />
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:w-48 sm:flex-none">
                <Label htmlFor={typeSelectId}>{modal.ui.typeTitle}</Label>
                <FilterSelect
                  id={typeSelectId}
                  value={typeFilter}
                  options={availableTypeOptions}
                  onChange={setTypeFilter}
                  label={modal.ui.typeTitle}
                  allLabel={locale.pages.parameters.allTypes}
                  optionLabels={modal.types}
                />
              </div>
              <Tooltip>
                <TooltipTrigger asChild>
                  <ActionButton
                    type="button"
                    variant="outline"
                    color="danger"
                    icon={<FilterX />}
                    disabled={!searchQuery.trim() && !statusFilter && !typeFilter}
                    aria-label={locale.pages.parameters.resetFilters}
                    onClick={() => {
                      setSearchQuery('');
                      setStatusFilter('');
                      setTypeFilter('');
                    }}
                  />
                </TooltipTrigger>
                <TooltipContent side="top">{locale.pages.parameters.resetFilters}</TooltipContent>
              </Tooltip>
            </div>
          }
        >
              {sortedParameters.length === 0 ? (
                <div className="flex min-h-0 flex-1 items-center justify-center p-8">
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
                                <span className="inline-flex">
                                  <ActionButton
                                    variant="outline"
                                    color="danger"
                                    icon={<Trash2 className="size-4" />}
                                    disabled={!canDeleteParameter}
                                    onClick={() => setDeleteId(parameter.id)}
                                    aria-label={`${locale.pages.parameters.ariaLabels.delete}: ${parameter.name}`}
                                  />
                                </span>
                              </TooltipTrigger>
                              <TooltipContent side="top">
                                {canDeleteParameter
                                  ? locale.pages.parameters.ariaLabels.delete
                                  : locale.pages.authorizationAdmin.denied}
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
        open={Boolean(deleteId) && canDeleteParameter}
        onOpenChange={(nextOpen) => !nextOpen && setDeleteId(undefined)}
        onConfirm={async () => {
          if (deleteId && canDeleteParameter) {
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
