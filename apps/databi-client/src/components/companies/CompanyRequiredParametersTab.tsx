'use client';

import { useCallback, useContext, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ReactReduxContext } from 'react-redux';
import { AlertCircle, SlidersHorizontal, Table2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  defaultTablesByExternalDb,
  TypeOfOriginEnum,
} from '@ikxvxn/databi-sharedtypes';
import {
  getCompanyRequiredParameters,
  saveCompanyRequiredParameters,
  type CompanyRequiredParameterConfig,
} from '@/api/companyService';
import { ApiError } from '@/api/apiClient';
import { getParamAliasForSource, getTableAliasForSource } from '@/i18n/sourceAliases';
import { getLocaleTexts } from '@/i18n';
import { invalidateTableNameCache } from '@/store/tableViewerSlice';
import { ActionButton } from '@/components/ui/action-button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ColumnSelectionChecklist } from '@/components/columnVisibility/ColumnSelectionChecklist';
import { ExpandableListItem } from '@/components/expandableListItem';
import DismissibleNotice from '@/components/feedback/DismissibleNotice';
import { SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { StatItem } from '@/components/statItem';

const provider = TypeOfOriginEnum.quickbooks_desktop;
export const configurableRequiredTables = (defaultTablesByExternalDb[provider] ?? [])
  .map(({ table, alias, defaultParams }) => ({
    table,
    alias,
    parameterNames: new Set(
      (defaultParams ?? []).flatMap(({ name, populationMethod }) =>
        name && (populationMethod === 'excel' || populationMethod === 'manual') ? [name] : []
      )
    ),
  }))
  .filter(({ parameterNames }) => parameterNames.size > 0);

function sameSelection(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((name) => b.includes(name));
}

export function useRequiredParametersSection({
  companyId,
  enabled = true,
}: {
  companyId: string;
  enabled?: boolean;
}) {
  const text = getLocaleTexts().pages.companyManagement.requiredParameters;
  const reduxContext = useContext(ReactReduxContext);
  const [configState, setConfigState] = useState<{
    companyId: string;
    configs?: CompanyRequiredParameterConfig[];
    error?: string;
  } | null>(null);
  const [savedByTable, setSavedByTable] = useState<Record<string, string[]>>({});
  const [selectedByTable, setSelectedByTable] = useState<Record<string, string[]>>({});
  const [tableErrors, setTableErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const loadController = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!enabled) {
      setConfigState(null);
      setSavedByTable({});
      setSelectedByTable({});
      setTableErrors({});
      return;
    }
    const controller = new AbortController();
    loadController.current = controller;
    setConfigState(null);
    setTableErrors({});
    getCompanyRequiredParameters(companyId, controller.signal)
      .then(configs => {
        if (controller.signal.aborted) return;
        const nextMap: Record<string, string[]> = {};
        for (const tableConfig of configurableRequiredTables) {
          nextMap[tableConfig.table] =
            configs.find(config => config.tableName === tableConfig.table)?.parameterNames ?? [];
        }
        setConfigState({ companyId, configs });
        setSavedByTable(nextMap);
        setSelectedByTable(nextMap);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setConfigState({
            companyId,
            error: error instanceof ApiError ? error.message : text.loadError,
          });
        }
      });

    return () => controller.abort();
  }, [companyId, enabled, text.loadError]);

  const currentConfig = configState?.companyId === companyId ? configState : null;

  const dirtyTables = useMemo(() => {
    if (!enabled || !currentConfig?.configs) return [];
    return configurableRequiredTables
      .map(item => item.table)
      .filter(table => !sameSelection(selectedByTable[table] ?? [], savedByTable[table] ?? []));
  }, [enabled, currentConfig?.configs, savedByTable, selectedByTable]);

  const staleBlockedTables = useMemo(() => {
    if (!enabled || !currentConfig?.configs) return [];
    return configurableRequiredTables
      .filter(({ table, parameterNames }) =>
        (selectedByTable[table] ?? []).some(name => !parameterNames.has(name))
      )
      .map(item => item.table);
  }, [enabled, currentConfig?.configs, selectedByTable]);

  const updateTableSelection = useCallback(
    (table: string, next: string[]) => {
      setSelectedByTable(prev => ({ ...prev, [table]: next }));
      setTableErrors(prev => {
        if (!prev[table]) return prev;
        const copy = { ...prev };
        delete copy[table];
        return copy;
      });
    },
    []
  );

  const saveDirtyTables = useCallback(async (showToast = true) => {
    if (!enabled || dirtyTables.length === 0) {
      return { ok: true, savedCount: 0, errorMessage: null as string | null };
    }
    const signal = loadController.current?.signal;
    setSaving(true);
    let savedCount = 0;
    let firstError: string | null = null;
    for (const table of dirtyTables) {
      try {
        const saved = await saveCompanyRequiredParameters(companyId, table, selectedByTable[table] ?? []);
        reduxContext?.store.dispatch(invalidateTableNameCache({ tableName: saved.tableName }));
        setSavedByTable(prev => ({ ...prev, [table]: saved.parameterNames }));
        setSelectedByTable(prev => ({ ...prev, [table]: saved.parameterNames }));
        savedCount += 1;
      } catch (error: unknown) {
        const message = error instanceof ApiError ? error.message : text.saveError;
        if (!firstError) firstError = message;
        setTableErrors(prev => ({ ...prev, [table]: message }));
      }
    }
    if (!signal?.aborted) {
      setSaving(false);
      if (savedCount > 0 && !firstError && showToast) {
        toast.success(text.saveSuccess);
      }
    }
    return { ok: !firstError, savedCount, errorMessage: firstError };
  }, [companyId, dirtyTables, enabled, reduxContext, selectedByTable, text.saveError, text.saveSuccess]);

  return {
    loading: enabled && !currentConfig,
    loadError: currentConfig?.error ?? null,
    selectedByTable,
    tableErrors,
    updateTableSelection,
    clearTableError: (table: string) =>
      setTableErrors(prev => {
        const copy = { ...prev };
        delete copy[table];
        return copy;
      }),
    dirtyTables,
    hasChanges: dirtyTables.length > 0,
    hasStaleBlocked: staleBlockedTables.length > 0,
    saving,
    saveDirtyTables,
  };
}

function RequiredParameterTable({
  tableConfig: { table, alias, parameterNames },
  selectedNames,
  expanded,
  onExpandedChange,
  loading,
  saving,
  saveError,
  onClearError,
  onSelectionChange,
}: {
  tableConfig: (typeof configurableRequiredTables)[number];
  selectedNames: string[];
  expanded: boolean;
  onExpandedChange: (next: boolean) => void;
  loading: boolean;
  saving: boolean;
  saveError?: string;
  onClearError: () => void;
  onSelectionChange: (next: string[]) => void;
}) {
  const locale = getLocaleTexts();
  const text = locale.pages.companyManagement.requiredParameters;
  const staleNames = selectedNames.filter(name => !parameterNames.has(name));
  const activeSelectedNames = selectedNames.filter(name => parameterNames.has(name));
  const tableLabel = getTableAliasForSource(provider, table, alias);
  const options = [...parameterNames].map(name => ({
    value: name,
    label: getParamAliasForSource(provider, table, name, name),
  }));
  const headingId = `required-parameters-${table}`;

  return (
    <section aria-labelledby={headingId} className="min-w-0">
      <ExpandableListItem
        id={`${headingId}-content`}
        expanded={loading ? false : expanded}
        onExpandedChange={next => { if (!loading) onExpandedChange(next); }}
        icon={<Table2 className="size-4 shrink-0 text-[var(--databi-primary)]" aria-hidden="true" />}
        title={<h3 id={headingId} className="text-sm font-semibold text-foreground">{tableLabel}</h3>}
        description={
          <StatItem
            inline
            icon={SlidersHorizontal}
            iconTooltip={text.selectedSummaryTooltip}
          >
            {loading ? (
              <Skeleton className="my-0.5 h-3 w-12" aria-hidden="true" />
            ) : (
              `${activeSelectedNames.length} / ${options.length}`
            )}
          </StatItem>
        }
      >
        <div className="grid min-w-0 gap-3">
          {saveError ? (
            <DismissibleNotice
              variant="error"
              closeLabel={locale.common.close}
              onDismiss={onClearError}
            >
              {saveError}
            </DismissibleNotice>
          ) : null}
          {staleNames.length > 0 ? (
            <Alert variant="destructive" className="databi-reveal">
              <AlertCircle />
              <AlertDescription className="w-full gap-2">
                <p>{text.staleParameters}</p>
                <ul className="grid w-full gap-2">
                  {staleNames.map(name => (
                    <li key={name} className="flex items-center justify-between gap-3 text-sm">
                      <code>{name}</code>
                      <ActionButton
                        type="button"
                        variant="outline"
                        color="danger"
                        onClick={() => onSelectionChange(selectedNames.filter(value => value !== name))}
                      >
                        {text.removeStaleParameter}
                      </ActionButton>
                    </li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          ) : null}
          <ColumnSelectionChecklist
            options={options}
            selectedValues={activeSelectedNames}
            onSelectionChange={next => onSelectionChange([...staleNames, ...next])}
            selectAllLabel={text.selectAll}
            clearLabel={text.deselectAll}
            ariaLabel={tableLabel}
            disabled={saving}
            maxColumns={3}
            maxHeightClassName="overflow-visible"
            searchLabel={text.searchLabel}
            searchPlaceholder={text.searchPlaceholder}
            noSearchResultsLabel={text.noSearchResults}
            clearSearchLabel={locale.common.ariaLabels.clearSearch}
          />
        </div>
      </ExpandableListItem>
    </section>
  );
}

export function RequiredParametersSectionBody({
  companyId,
  state,
}: {
  companyId: string;
  state: ReturnType<typeof useRequiredParametersSection>;
}) {
  const text = getLocaleTexts().pages.companyManagement.requiredParameters;
  const [expandedTable, setExpandedTable] = useState<string | null>(null);

  return (
    <div className="grid min-w-0 gap-3 [&>[data-slot=subsection-title]]:mb-2">
      <SubseccionTitleGroup
        title={text.title}
        Icon={SlidersHorizontal}
        balancedSpacing
      />
      {state.loading ? (
        <span className="sr-only" role="status" aria-busy="true">{text.loading}</span>
      ) : null}
      {state.loadError ? (
        <Alert variant="destructive" className="databi-reveal">
          <AlertCircle />
          <AlertDescription>{state.loadError}</AlertDescription>
        </Alert>
      ) : (
        <div className="grid min-w-0 gap-3">
          {configurableRequiredTables.map(tableConfig => (
            <RequiredParameterTable
              key={`${companyId}-${tableConfig.table}`}
              tableConfig={tableConfig}
              selectedNames={state.selectedByTable[tableConfig.table] ?? []}
              expanded={!state.loading && expandedTable === tableConfig.table}
              onExpandedChange={next => setExpandedTable(next ? tableConfig.table : null)}
              loading={state.loading}
              saving={state.saving}
              saveError={state.tableErrors[tableConfig.table]}
              onClearError={() => state.clearTableError(tableConfig.table)}
              onSelectionChange={next => state.updateTableSelection(tableConfig.table, next)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function CompanyRequiredParametersTab({
  companyId,
}: {
  companyId: string;
}) {
  const text = getLocaleTexts().pages.companyManagement.requiredParameters;
  const state = useRequiredParametersSection({ companyId, enabled: true });

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state.saving || state.hasStaleBlocked || !state.hasChanges) return;
    await state.saveDirtyTables(true);
  };

  return (
    <Card className="min-w-0 gap-4 p-4">
      <form className="grid min-w-0 gap-4" onSubmit={event => void handleSubmit(event)}>
        <RequiredParametersSectionBody companyId={companyId} state={state} />
        <div className="flex justify-end border-t pt-4">
          <ActionButton
            type="submit"
            variant="primary"
            loading={state.saving}
            disabled={state.loading || state.saving || state.hasStaleBlocked || !state.hasChanges}
            aria-busy={state.saving}
          >
            {state.saving ? text.saving : getLocaleTexts().common.save}
          </ActionButton>
        </div>
      </form>
    </Card>
  );
}
