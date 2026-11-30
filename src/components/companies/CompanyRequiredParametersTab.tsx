'use client';

import { useEffect, useRef, useState } from 'react';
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
import { useAppDispatch } from '@/hooks/useStore';
import { invalidateTableNameCache } from '@/store/tableViewerSlice';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadingState } from '@/components/ui/loading-state';
import DismissibleNotice from '@/components/feedback/DismissibleNotice';

const provider = TypeOfOriginEnum.quickbooks_desktop;
const configurableTables = (defaultTablesByExternalDb[provider] ?? [])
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

function RequiredParameterTable({
  tableConfig: { table, alias, parameterNames },
  initialNames,
  onSave,
}: {
  tableConfig: (typeof configurableTables)[number];
  initialNames: string[];
  onSave: (table: string, names: string[]) => Promise<CompanyRequiredParameterConfig>;
}) {
  const locale = getLocaleTexts();
  const text = locale.pages.companyManagement.requiredParameters;
  const [savedNames, setSavedNames] = useState(initialNames);
  const [selectedNames, setSelectedNames] = useState(initialNames);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const staleNames = selectedNames.filter(name => !parameterNames.has(name));
  const hasChanges = selectedNames.length !== savedNames.length ||
    selectedNames.some(name => !savedNames.includes(name));

  const changeSelection = (update: (current: string[]) => string[]) => {
    setSelectedNames(update);
    setSaveError(null);
  };

  const save = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      const saved = await onSave(table, selectedNames);
      setSelectedNames(saved.parameterNames);
      setSavedNames(saved.parameterNames);
    } catch (error: unknown) {
      setSaveError(error instanceof ApiError ? error.message : text.saveError);
    } finally {
      setSaving(false);
    }
  };

  const headingId = `required-parameters-${table}`;
  return (
    <section aria-labelledby={headingId} className="grid gap-3 rounded-md border p-4">
      <h3 id={headingId} className="font-semibold">
        {getTableAliasForSource(provider, table, alias)}
      </h3>
      {saveError ? (
        <DismissibleNotice
          variant="error"
          closeLabel={locale.common.close}
          onDismiss={() => setSaveError(null)}
        >
          {saveError}
        </DismissibleNotice>
      ) : null}
      {staleNames.length > 0 ? (
        <div className="grid gap-3 rounded-md border border-destructive/30 bg-destructive/5 p-3">
          <p className="text-sm text-destructive">{text.staleParameters}</p>
          <ul className="grid gap-2">
            {staleNames.map(name => (
              <li key={name} className="flex items-center justify-between gap-3 text-sm">
                <code>{name}</code>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => changeSelection(current => current.filter(value => value !== name))}
                >
                  {text.removeStaleParameter}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={saving}
          onClick={() => changeSelection(() => [...staleNames, ...parameterNames])}
        >
          {text.selectAll}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={saving}
          onClick={() => changeSelection(() => staleNames)}
        >
          {text.deselectAll}
        </Button>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {[...parameterNames].map(name => (
          <label key={name} className="flex min-h-10 items-center gap-3 rounded-md border p-3 text-sm">
            <input
              type="checkbox"
              checked={selectedNames.includes(name)}
              disabled={saving}
              onChange={event => {
                const checked = event.target.checked;
                changeSelection(current =>
                  checked ? [...current, name] : current.filter(value => value !== name)
                );
              }}
              className="size-4 accent-primary"
            />
            <span>{getParamAliasForSource(provider, table, name, name)}</span>
          </label>
        ))}
      </div>
      <div className="flex justify-end">
        <Button
          type="button"
          disabled={saving || staleNames.length > 0 || !hasChanges}
          aria-busy={saving}
          onClick={() => void save()}
        >
          {saving ? text.saving : text.save}
        </Button>
      </div>
    </section>
  );
}

export default function CompanyRequiredParametersTab({
  companyId,
}: {
  companyId: string;
}) {
  const locale = getLocaleTexts();
  const text = locale.pages.companyManagement.requiredParameters;
  const dispatch = useAppDispatch();
  const [configState, setConfigState] = useState<{
    companyId: string;
    configs?: CompanyRequiredParameterConfig[];
    error?: string;
  } | null>(null);
  const currentConfig = configState?.companyId === companyId ? configState : null;
  const loadController = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    loadController.current = controller;
    setConfigState(null);
    getCompanyRequiredParameters(companyId, controller.signal)
      .then(configs => {
        if (!controller.signal.aborted) setConfigState({ companyId, configs });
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
  }, [companyId, text.loadError]);

  const saveTable = async (table: string, names: string[]) => {
    const signal = loadController.current?.signal;
    const saved = await saveCompanyRequiredParameters(companyId, table, names);
    dispatch(invalidateTableNameCache({ tableName: saved.tableName }));
    if (signal && !signal.aborted) toast.success(text.saveSuccess);
    return saved;
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{text.title}</CardTitle>
        <CardDescription>{text.description}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        {!currentConfig ? (
          <LoadingState label={text.loading} />
        ) : currentConfig.error ? (
          <p role="alert" className="text-sm text-destructive">{currentConfig.error}</p>
        ) : (
          configurableTables.map(tableConfig => (
            <RequiredParameterTable
              key={`${companyId}-${tableConfig.table}`}
              tableConfig={tableConfig}
              initialNames={
                currentConfig.configs?.find(config => config.tableName === tableConfig.table)
                  ?.parameterNames ?? []
              }
              onSave={saveTable}
            />
          ))
        )}
      </CardContent>
    </Card>
  );
}
