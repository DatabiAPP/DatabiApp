'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  defaultTablesByExternalDb,
  TypeOfOriginEnum,
  type CompanySummary,
} from '@ikxvxn/databi-sharedtypes';
import {
  getCompanyRequiredParameters,
  getRequiredParameterCompanies,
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
import { Label } from '@/components/ui/label';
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
  canManageAnyCompany = false,
}: {
  companyId?: string;
  canManageAnyCompany?: boolean;
}) {
  const locale = getLocaleTexts();
  const text = locale.pages.companyManagement.requiredParameters;
  const dispatch = useAppDispatch();
  const [targetCompanies, setTargetCompanies] = useState<CompanySummary[]>([]);
  const [targetCompaniesLoading, setTargetCompaniesLoading] = useState(canManageAnyCompany);
  const [selectedTargetCompanyId, setSelectedTargetCompanyId] = useState(companyId ?? '');
  const [companyError, setCompanyError] = useState<string | null>(null);
  const [configState, setConfigState] = useState<{
    companyId: string;
    configs?: CompanyRequiredParameterConfig[];
    error?: string;
  } | null>(null);
  const [pendingSaves, setPendingSaves] = useState(0);
  const activeCompanyId = canManageAnyCompany ? selectedTargetCompanyId : companyId ?? '';
  const currentConfig = configState?.companyId === activeCompanyId ? configState : null;
  const activeCompanyIdRef = useRef(activeCompanyId);
  activeCompanyIdRef.current = activeCompanyId;

  useEffect(() => {
    if (!canManageAnyCompany) return;

    const controller = new AbortController();
    setTargetCompaniesLoading(true);
    setCompanyError(null);
    getRequiredParameterCompanies(controller.signal)
      .then(companies => {
        if (controller.signal.aborted) return;
        setTargetCompanies(companies);
        setSelectedTargetCompanyId(current => {
          if (companyId && companies.some(company => company.id === companyId)) return companyId;
          if (current && companies.some(company => company.id === current)) return current;
          return companies[0]?.id ?? '';
        });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setCompanyError(error instanceof ApiError ? error.message : text.loadError);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setTargetCompaniesLoading(false);
      });

    return () => controller.abort();
  }, [canManageAnyCompany, companyId, text.loadError]);

  useEffect(() => {
    if (!activeCompanyId) return;

    setConfigState(null);
    const controller = new AbortController();
    getCompanyRequiredParameters(activeCompanyId, controller.signal)
      .then(configs => {
        if (!controller.signal.aborted) setConfigState({ companyId: activeCompanyId, configs });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setConfigState({
            companyId: activeCompanyId,
            error: error instanceof ApiError ? error.message : text.loadError,
          });
        }
      });

    return () => controller.abort();
  }, [activeCompanyId, text.loadError]);

  const saveTable = async (table: string, names: string[]) => {
    setPendingSaves(count => count + 1);
    try {
      const saved = await saveCompanyRequiredParameters(activeCompanyId, table, names);
      dispatch(invalidateTableNameCache({ tableName: saved.tableName }));
      if (activeCompanyIdRef.current === activeCompanyId) toast.success(text.saveSuccess);
      return saved;
    } finally {
      setPendingSaves(count => count - 1);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{text.title}</CardTitle>
        <CardDescription>{text.description}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        {canManageAnyCompany ? (
          <div className="grid max-w-xl gap-2">
            <Label htmlFor="required-parameters-company">{text.targetCompany}</Label>
            <select
              id="required-parameters-company"
              value={selectedTargetCompanyId}
              onChange={event => setSelectedTargetCompanyId(event.target.value)}
              disabled={targetCompaniesLoading || pendingSaves > 0 || targetCompanies.length === 0}
              className="h-10 rounded-md border border-input bg-background px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50"
            >
              {targetCompanies.length === 0 ? (
                <option value="">{targetCompaniesLoading ? text.loadingCompanies : text.noCompanies}</option>
              ) : (
                targetCompanies.map(company => (
                  <option key={company.id} value={company.id}>{company.name}</option>
                ))
              )}
            </select>
          </div>
        ) : null}
        {companyError || currentConfig?.error ? (
          <p role="alert" className="text-sm text-destructive">{companyError ?? currentConfig?.error}</p>
        ) : null}
        {canManageAnyCompany && targetCompaniesLoading ? (
          <p role="status" className="text-sm text-muted-foreground">{text.loadingCompanies}</p>
        ) : activeCompanyId && !currentConfig ? (
          <p role="status" className="text-sm text-muted-foreground">{text.loading}</p>
        ) : currentConfig?.configs ? (
          configurableTables.map(tableConfig => (
            <RequiredParameterTable
              key={`${activeCompanyId}-${tableConfig.table}`}
              tableConfig={tableConfig}
              initialNames={
                currentConfig.configs?.find(config => config.tableName === tableConfig.table)
                  ?.parameterNames ?? []
              }
              onSave={saveTable}
            />
          ))
        ) : !activeCompanyId && !companyError ? (
          <p className="text-sm text-muted-foreground">{text.noCompanies}</p>
        ) : null}
      </CardContent>
    </Card>
  );
}
