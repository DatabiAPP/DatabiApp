'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { AlertCircle, Coins, Database, Info, Package, Plus, Trash2 } from 'lucide-react';
import type {
  CompanyAdvancedSettings,
  CurrencyCode as CompanyCurrency,
  ItemType as CompanyItemType,
} from '@ikxvxn/databi-sharedtypes';
import { ApiError } from '@/api/apiClient';
import {
  getCompanyAdvancedSettings,
  saveCompanyAdvancedSettings,
  type CompanyAdvancedSettingsResponse,
} from '@/api/companyService';
import { getLocaleTexts } from '@/i18n';
import { ActionButton } from '@/components/ui/action-button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import DismissibleNotice from '@/components/feedback/DismissibleNotice';
import { Skeleton } from '@/components/ui/skeleton';
import { SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  RequiredParametersSectionBody,
  useRequiredParametersSection,
} from '@/components/companies/CompanyRequiredParametersTab';

const currencies: CompanyCurrency[] = ['CRC', 'USD', 'EUR'];
const itemTypes: CompanyItemType[] = [
  'inventory', 'inventory_assembly', 'non_inventory', 'service', 'other_charge', 'group',
];

type State = { companyId: string; data?: CompanyAdvancedSettingsResponse; error?: string };

function settingsEqual(a: CompanyAdvancedSettings, b: CompanyAdvancedSettings): boolean {
  return JSON.stringify({
    dataSource: a.dataSource,
    consolidatedCustomer: a.consolidatedCustomer,
    multiCurrency: a.multiCurrency,
    currencies: a.currencies,
    baseCurrency: a.baseCurrency,
    currencyLinks: a.currencyLinks,
    enabledItemTypes: a.enabledItemTypes,
  }) === JSON.stringify({
    dataSource: b.dataSource,
    consolidatedCustomer: b.consolidatedCustomer,
    multiCurrency: b.multiCurrency,
    currencies: b.currencies,
    baseCurrency: b.baseCurrency,
    currencyLinks: b.currencyLinks,
    enabledItemTypes: b.enabledItemTypes,
  });
}

export default function CompanyAdvancedSettingsTab({
  companyId,
  canUpdate,
  canManageRequiredParameters = false,
  onSaved,
}: {
  companyId: string;
  canUpdate: boolean;
  canManageRequiredParameters?: boolean;
  onSaved?: (result: CompanyAdvancedSettingsResponse) => void;
}) {
  const locale = getLocaleTexts();
  const text = locale.pages.companyManagement.advancedSettings;
  const requiredText = locale.pages.companyManagement.requiredParameters;
  const [state, setState] = useState<State | null>(null);
  const [settings, setSettings] = useState<CompanyAdvancedSettings | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [stale, setStale] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [newlyAddedLinkId, setNewlyAddedLinkId] = useState<string | null>(null);
  const [exitingLinkIds, setExitingLinkIds] = useState<string[]>([]);
  const controllerRef = useRef<AbortController | null>(null);
  const linkIdsRef = useRef<string[]>([]);
  const nextLinkIdRef = useRef(0);
  const removeTimersRef = useRef<number[]>([]);
  const current = state?.companyId === companyId ? state : null;
  const requiredParams = useRequiredParametersSection({
    companyId,
    enabled: canManageRequiredParameters,
  });

  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;
    setState(null);
    setSettings(null);
    setError(null);
    setConfirmed(false);
    setSaving(false);
    setStale(false);
    setNewlyAddedLinkId(null);
    setExitingLinkIds([]);
    linkIdsRef.current = [];
    removeTimersRef.current.forEach(timerId => window.clearTimeout(timerId));
    removeTimersRef.current = [];
    getCompanyAdvancedSettings(companyId, controller.signal)
      .then(data => {
        if (controller.signal.aborted) return;
        linkIdsRef.current = data.settings.currencyLinks.map(
          () => `link-${++nextLinkIdRef.current}`
        );
        setState({ companyId, data });
        setSettings(data.settings);
      })
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted) {
          setState({ companyId, error: requestError instanceof ApiError ? requestError.message : text.loadError });
        }
      });
    return () => controller.abort();
  }, [companyId, attempt, text.loadError]);

  const change = (next: CompanyAdvancedSettings) => {
    setSettings(next);
    setConfirmed(false);
    if (!stale) setError(null);
  };

  const syncCurrencyLinks = (
    nextMultiCurrency: boolean,
    nextBaseCurrency: CompanyCurrency,
    links: CompanyAdvancedSettings['currencyLinks']
  ) => {
    // Keep stable row IDs aligned with surviving links so Radix Select never reuses an unmounted row's key/state.
    const seenOrigins = new Set<CompanyCurrency>();
    const pairs = links
      .map((link, index) => ({
        link,
        id: linkIdsRef.current[index] ?? `link-${++nextLinkIdRef.current}`,
      }))
      .filter(({ link }) => {
        if (!currencies.includes(link.from) || link.from === nextBaseCurrency || seenOrigins.has(link.from)) {
          return false;
        }
        seenOrigins.add(link.from);
        return true;
      })
      .map(({ link, id }) => ({
        link: nextMultiCurrency ? link : { ...link, to: nextBaseCurrency },
        id,
      }));
    const survivingIds = new Set(pairs.map(pair => pair.id));
    linkIdsRef.current = pairs.map(pair => pair.id);
    setExitingLinkIds(prev => prev.filter(id => survivingIds.has(id)));
    return pairs.map(pair => pair.link);
  };

  const sources = current?.data?.sources ?? [];
  const mismatch = !!settings && sources.some(
    source => {
      const declared = settings.sourceHomeCurrencies?.find(
        entry => entry.sourceId.toLowerCase() === source.id.toLowerCase()
      )?.currency;
      const currency = source.effectiveHomeCurrency ?? source.homeCurrency ?? declared;
      return currency && currency !== settings.baseCurrency;
    }
  );
  const disabled = !canUpdate || saving || requiredParams.saving;
  const activeCurrencyLinks = settings
    ? settings.currencyLinks.filter((_, i) => !exitingLinkIds.includes(linkIdsRef.current[i] ?? ''))
    : [];
  const effectiveSettings = settings
    ? { ...settings, currencyLinks: activeCurrencyLinks }
    : null;
  const usedLinkOrigins = new Set(activeCurrencyLinks.map(link => link.from));
  const allowedLinkTargets = effectiveSettings
    ? effectiveSettings.multiCurrency
      ? effectiveSettings.currencies
      : [effectiveSettings.baseCurrency]
    : [];
  const initialLinkSource = effectiveSettings && currencies.find(from =>
    from !== effectiveSettings.baseCurrency &&
    !usedLinkOrigins.has(from) &&
    allowedLinkTargets.some(to => to !== from)
  );
  const initialLinkTarget = initialLinkSource && allowedLinkTargets.find(to => to !== initialLinkSource);
  const advancedDirty = Boolean(
    effectiveSettings && current?.data?.settings && !settingsEqual(effectiveSettings, current.data.settings)
  );

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const signal = controllerRef.current?.signal;
    if (saving || requiredParams.saving || !signal || signal.aborted) return;

    const shouldSaveAdvanced =
      canUpdate &&
      Boolean(effectiveSettings && current?.data && !stale) &&
      (advancedDirty || !canManageRequiredParameters || !requiredParams.hasChanges);
    const shouldSaveRequired = canManageRequiredParameters && requiredParams.hasChanges;

    if (shouldSaveAdvanced && effectiveSettings && current?.data) {
      if (!effectiveSettings.currencies.length || !effectiveSettings.currencies.includes(effectiveSettings.baseCurrency)) {
        setError(text.invalidCurrencies);
        return;
      }
      if (
        effectiveSettings.currencyLinks.some(
          link =>
            link.from === effectiveSettings.baseCurrency ||
            link.from === link.to ||
            !allowedLinkTargets.includes(link.to)
        ) ||
        new Set(effectiveSettings.currencyLinks.map(link => link.from)).size !== effectiveSettings.currencyLinks.length
      ) {
        setError(text.invalidLinks);
        return;
      }
      if (mismatch && !confirmed) {
        setError(text.mismatch);
        return;
      }
      if (effectiveSettings.consolidatedCustomer === undefined) {
        setError(text.consolidationRequired);
        return;
      }
    }

    if (shouldSaveRequired && requiredParams.hasStaleBlocked) {
      return;
    }

    setError(null);
    let advancedSavedOk = false;
    let advancedErrorMsg: string | null = null;

    if (shouldSaveAdvanced && effectiveSettings && current?.data) {
      setSaving(true);
      try {
        const payload = {
          ...effectiveSettings,
          consolidatedCustomer: effectiveSettings.consolidatedCustomer!,
          revision: current.data.revision,
          ...(mismatch ? { confirmMismatches: true } : {}),
        };
        delete payload.sourceHomeCurrencies;
        const result = await saveCompanyAdvancedSettings(companyId, payload, signal);
        if (signal.aborted) return;
        linkIdsRef.current = result.settings.currencyLinks.map(
          () => `link-${++nextLinkIdRef.current}`
        );
        setExitingLinkIds([]);
        setState({ companyId, data: result });
        setSettings(result.settings);
        setConfirmed(false);
        onSaved?.(result);
        advancedSavedOk = true;
      } catch (requestError: unknown) {
        if (!signal.aborted) {
          if (requestError instanceof ApiError && requestError.code === 'COMPANY_ADVANCED_SETTINGS_STALE') {
            setStale(true);
            advancedErrorMsg = text.stale;
          } else {
            advancedErrorMsg = requestError instanceof ApiError ? requestError.message : text.saveError;
          }
          setError(advancedErrorMsg);
        }
      } finally {
        if (!signal.aborted) setSaving(false);
      }
    }

    let requiredResult: { ok: boolean; savedCount: number; errorMessage: string | null } = {
      ok: true,
      savedCount: 0,
      errorMessage: null,
    };
    if (shouldSaveRequired) {
      requiredResult = await requiredParams.saveDirtyTables(false);
    }

    if (signal.aborted) return;

    if (advancedSavedOk && (!shouldSaveRequired || requiredResult.ok)) {
      toast.success(text.saved);
    } else if (!shouldSaveAdvanced && requiredResult.savedCount > 0 && requiredResult.ok) {
      toast.success(requiredText.saveSuccess);
    } else if (advancedSavedOk && requiredResult.errorMessage) {
      toast.success(text.saved);
      setError(requiredResult.errorMessage);
    } else if (!advancedErrorMsg && requiredResult.errorMessage) {
      setError(requiredResult.errorMessage);
    }
  }

  const showFooterSave = canUpdate || canManageRequiredParameters;
  const anySaving = saving || requiredParams.saving;

  return (
    <Card className="flex min-h-0 min-w-0 flex-1 flex-col gap-0 overflow-hidden p-4">
      <form className="flex min-h-0 flex-1 flex-col" onSubmit={event => void save(event)}>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1">
          <div className="grid min-w-0 gap-5 [&>[data-slot=subsection-title]]:mb-0">
            <SubseccionTitleGroup
              title={text.generalSection}
              Icon={Database}
              balancedSpacing
            />
        {!current ? (
          <div className="grid min-w-0 gap-5" role="status" aria-busy="true">
            <span className="sr-only">{text.loading}</span>
            <div className="grid min-w-0 gap-4 md:grid-cols-2">
              <div className="grid min-w-0 gap-1.5">
                <Label>{text.source}</Label>
                <Skeleton className="h-9 w-full" />
              </div>
              <div className="grid min-w-0 gap-1.5">
                <Label>{text.consolidation}</Label>
                <Skeleton className="h-9 w-full" />
              </div>
            </div>
            <Separator />
            <div className="grid min-w-0 gap-3 [&>[data-slot=subsection-title]]:mb-2">
              <SubseccionTitleGroup
                title={text.currencyGroup}
                Icon={Coins}
                balancedSpacing
                action={<Skeleton className="h-9 w-32" />}
              />
              <div className="grid min-w-0 items-end gap-4 md:grid-cols-2">
                <div className="grid min-w-0 gap-1.5">
                  <Label className="min-h-6">{text.currencies}</Label>
                  <div className="grid grid-cols-3 gap-2.5">
                    <Skeleton className="h-9 w-full" />
                    <Skeleton className="h-9 w-full" />
                    <Skeleton className="h-9 w-full" />
                  </div>
                </div>
                <div className="grid min-w-0 gap-1.5">
                  <Label className="min-h-6">{text.baseCurrency}</Label>
                  <Skeleton className="h-9 w-full" />
                </div>
              </div>
              <Skeleton className="h-14 w-full rounded-lg" />
            </div>
            <Separator />
            <div className="grid min-w-0 gap-3 [&>[data-slot=subsection-title]]:mb-2">
              <SubseccionTitleGroup
                title={text.itemTypes}
                Icon={Package}
                balancedSpacing
              />
              <div className="grid min-w-0 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }, (_, index) => (
                  <Skeleton key={index} className="h-9 w-full" />
                ))}
              </div>
            </div>
          </div>
        ) : current.error ? (
          <div className="databi-reveal grid gap-3">
            <Alert variant="destructive">
              <AlertCircle />
              <AlertDescription>{current.error}</AlertDescription>
            </Alert>
            <div>
              <ActionButton type="button" variant="outline" color="primary" onClick={() => setAttempt(value => value + 1)}>
                {text.retry}
              </ActionButton>
            </div>
          </div>
        ) : settings ? (
          <div className="databi-reveal grid min-w-0 gap-5">
            {!canUpdate ? <p className="text-sm text-muted-foreground">{text.readOnly}</p> : null}
            <fieldset className="grid min-w-0 gap-5">
              <div className="grid min-w-0 gap-4 md:grid-cols-2">
                <div className="grid min-w-0 gap-1.5">
                  <Label htmlFor="advanced-source">{text.source}</Label>
                  <Select value={settings.dataSource} disabled={disabled}>
                    <SelectTrigger id="advanced-source"><SelectValue /></SelectTrigger>
                    <SelectContent><SelectGroup>
                      <SelectItem value="quickbooks_desktop">{text.desktop}</SelectItem>
                      <SelectItem value="quickbooks_online" disabled>{text.online}</SelectItem>
                    </SelectGroup></SelectContent>
                  </Select>
                </div>
                <div className="grid min-w-0 gap-1.5">
                  <Label htmlFor="advanced-consolidation">{text.consolidation}</Label>
                  <Select
                    value={settings.consolidatedCustomer === undefined ? 'legacy' : String(settings.consolidatedCustomer)}
                    disabled={disabled}
                    onValueChange={value => change({
                      ...settings,
                      consolidatedCustomer: value === 'legacy' ? undefined : value === 'true',
                    })}
                  >
                    <SelectTrigger id="advanced-consolidation"><SelectValue placeholder={text.legacy} /></SelectTrigger>
                    <SelectContent><SelectGroup>
                      {current.data?.settings.consolidatedCustomer === undefined ? (
                        <SelectItem value="legacy">{text.legacy}</SelectItem>
                      ) : null}
                      <SelectItem value="true">{text.yes}</SelectItem>
                      <SelectItem value="false">{text.no}</SelectItem>
                    </SelectGroup></SelectContent>
                  </Select>
                </div>
              </div>

              <Separator />

              <fieldset className="grid min-w-0 gap-3 [&>[data-slot=subsection-title]]:mb-2">
                <legend className="sr-only">{text.currencyGroup}</legend>
                <SubseccionTitleGroup
                  title={text.currencyGroup}
                  Icon={Coins}
                  balancedSpacing
                  action={(
                    <div className="flex min-h-9 items-center gap-2.5 rounded-md border px-3 py-1.5 [@media(pointer:coarse)]:min-h-11">
                      <Switch
                        id="advanced-multicurrency"
                        disabled={disabled}
                        checked={settings.multiCurrency}
                        onCheckedChange={checked => {
                          const nextCurrencies =
                            !checked && !settings.currencies.includes(settings.baseCurrency)
                              ? [...settings.currencies, settings.baseCurrency]
                              : settings.currencies;
                          change({
                            ...settings,
                            multiCurrency: checked,
                            currencies: nextCurrencies,
                            currencyLinks: syncCurrencyLinks(checked, settings.baseCurrency, settings.currencyLinks),
                          });
                        }}
                      />
                      <Label htmlFor="advanced-multicurrency" className="cursor-pointer font-normal">
                        {text.multiCurrency}
                      </Label>
                    </div>
                  )}
                />
                <div
                  className={`grid min-w-0 items-end gap-y-4 transition-[grid-template-columns] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                    settings.multiCurrency
                      ? 'md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]'
                      : 'md:grid-cols-[minmax(0,1fr)_minmax(0,0fr)]'
                  }`}
                >
                  <div className="grid min-w-0 gap-1.5">
                    <div className="flex min-h-6 items-center gap-1.5">
                      <Label htmlFor="advanced-base">{text.baseCurrency}</Label>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button type="button" aria-label={text.baseCurrencyHelpLabel} className="rounded-sm p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none">
                            <Info className="size-4" aria-hidden="true" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent side="bottom" align="start" sideOffset={6} className="max-w-xs">{text.currencyHelp}</TooltipContent>
                      </Tooltip>
                    </div>
                    <Select
                      value={settings.baseCurrency}
                      disabled={disabled}
                      onValueChange={value => {
                        if (!currencies.includes(value as CompanyCurrency)) return;
                        const nextBase = value as CompanyCurrency;
                        const nextCurrencies =
                          !settings.multiCurrency && !settings.currencies.includes(nextBase)
                            ? [...settings.currencies, nextBase]
                            : settings.currencies;
                        change({
                          ...settings,
                          baseCurrency: nextBase,
                          currencies: nextCurrencies,
                          currencyLinks: syncCurrencyLinks(settings.multiCurrency, nextBase, settings.currencyLinks),
                        });
                      }}
                    >
                      <SelectTrigger id="advanced-base"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {currencies.map(currency => <SelectItem key={currency} value={currency}>{currency}</SelectItem>)}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>
                  <div
                    className={`grid min-w-0 overflow-hidden transition-[grid-template-rows,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none md:grid-rows-[1fr] ${
                      settings.multiCurrency
                        ? 'grid-rows-[1fr] opacity-100'
                        : 'grid-rows-[0fr] opacity-0 md:grid-rows-[1fr]'
                    }`}
                    aria-hidden={!settings.multiCurrency}
                    inert={!settings.multiCurrency}
                  >
                    <div
                      role="group"
                      aria-labelledby="advanced-currencies-label"
                      className={`grid min-h-0 min-w-0 gap-1.5 overflow-hidden transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none md:pl-4 ${
                        settings.multiCurrency ? 'translate-x-0 opacity-100' : 'translate-x-8 opacity-0'
                      }`}
                    >
                      <Label id="advanced-currencies-label" className="min-h-6 whitespace-nowrap">{text.currencies}</Label>
                      <div className="grid min-w-0 grid-cols-3 gap-2.5">
                        {currencies.map(currency => (
                          <label key={currency} className="flex h-9 min-w-0 cursor-pointer items-center justify-start gap-2 whitespace-nowrap rounded-md border px-3 text-sm font-normal transition-colors hover:bg-muted/30 motion-reduce:transition-none [@media(pointer:coarse)]:min-h-11">
                            <Checkbox
                              disabled={disabled || !settings.multiCurrency}
                              checked={settings.currencies.includes(currency)}
                              onChange={event => change({
                                ...settings,
                                currencies: event.target.checked
                                  ? [...settings.currencies, currency]
                                  : settings.currencies.filter(value => value !== currency),
                              })}
                            />
                            {currency}
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
                <fieldset className="grid min-w-0 gap-3 rounded-lg border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <legend className="text-sm font-medium text-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        {text.links}
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button type="button" aria-label={text.linksHelpLabel} className="rounded-sm p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none">
                              <Info className="size-4" aria-hidden="true" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent side="bottom" align="start" sideOffset={6} className="max-w-xs">{text.linksHelp}</TooltipContent>
                        </Tooltip>
                      </span>
                    </legend>
                    <ActionButton
                      type="button"
                      variant="outline"
                      color="primary"
                      icon={<Plus />}
                      disabled={disabled || activeCurrencyLinks.length >= currencies.length - 1 || !initialLinkSource || !initialLinkTarget}
                      onClick={() => {
                        if (initialLinkSource && initialLinkTarget) {
                          const newId = `link-${++nextLinkIdRef.current}`;
                          linkIdsRef.current = [...linkIdsRef.current, newId];
                          setNewlyAddedLinkId(newId);
                          change({
                            ...settings,
                            currencyLinks: [...settings.currencyLinks, { from: initialLinkSource, to: initialLinkTarget }],
                          });
                          if (typeof requestAnimationFrame === 'function') {
                            requestAnimationFrame(() => setNewlyAddedLinkId(null));
                          } else {
                            setNewlyAddedLinkId(null);
                          }
                        }
                      }}
                    >
                      {text.addLink}
                    </ActionButton>
                  </div>
                  {settings.currencyLinks.map((link, index) => {
                    const linkId = linkIdsRef.current[index] ?? `link-fallback-${index}`;
                    const isExiting = exitingLinkIds.includes(linkId);
                    const isClosed = isExiting || newlyAddedLinkId === linkId;
                    return (
                      <div
                        key={linkId}
                        aria-hidden={isExiting || undefined}
                        inert={isExiting}
                        className="expandable-list-content min-w-0"
                        data-state={isClosed ? 'closed' : 'open'}
                      >
                        <div className="grid min-h-0 min-w-0 items-end gap-3 overflow-hidden sm:grid-cols-[1fr_1fr_auto]">
                      <div className="grid min-w-0 gap-1.5">
                        <Label htmlFor={`advanced-link-from-${index}`}>{text.linkFrom}</Label>
                        <Select
                          value={link.from}
                          disabled={disabled}
                          onValueChange={value => {
                            if (!currencies.includes(value as CompanyCurrency)) return;
                            change({
                              ...settings,
                              currencyLinks: settings.currencyLinks.map((entry, i) =>
                                i === index ? { ...entry, from: value as CompanyCurrency } : entry
                              ),
                            });
                          }}
                        >
                          <SelectTrigger id={`advanced-link-from-${index}`}><SelectValue /></SelectTrigger>
                          <SelectContent><SelectGroup>
                            {currencies
                              .filter(currency => {
                                if (currency === link.from) return true;
                                if (currency === settings.baseCurrency || currency === link.to) return false;
                                return !settings.currencyLinks.some((other, otherIndex) => {
                                  if (otherIndex === index) return false;
                                  const otherId = linkIdsRef.current[otherIndex] ?? '';
                                  return !exitingLinkIds.includes(otherId) && other.from === currency;
                                });
                              })
                              .map(currency => (
                                <SelectItem
                                  key={currency}
                                  value={currency}
                                  disabled={currency === link.to || currency === settings.baseCurrency}
                                >
                                  {currency}
                                </SelectItem>
                              ))}
                          </SelectGroup></SelectContent>
                        </Select>
                      </div>
                      <div className="grid min-w-0 gap-1.5">
                        <Label htmlFor={`advanced-link-to-${index}`}>{text.linkTo}</Label>
                        <Select
                          value={link.to}
                          disabled={disabled}
                          onValueChange={value => {
                            if (!currencies.includes(value as CompanyCurrency)) return;
                            change({
                              ...settings,
                              currencyLinks: settings.currencyLinks.map((entry, i) =>
                                i === index ? { ...entry, to: value as CompanyCurrency } : entry
                              ),
                            });
                          }}
                        >
                          <SelectTrigger id={`advanced-link-to-${index}`}><SelectValue /></SelectTrigger>
                          <SelectContent><SelectGroup>
                            {currencies
                              .filter(currency => {
                                if (currency === link.to) return true;
                                if (currency === link.from || usedLinkOrigins.has(currency)) return false;
                                return allowedLinkTargets.includes(currency);
                              })
                              .map(currency => (
                                <SelectItem
                                  key={currency}
                                  value={currency}
                                  disabled={currency === link.from || !allowedLinkTargets.includes(currency)}
                                >
                                  {currency}
                                </SelectItem>
                              ))}
                          </SelectGroup></SelectContent>
                        </Select>
                      </div>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <ActionButton
                            type="button"
                            variant="outline"
                            color="danger"
                            icon={<Trash2 />}
                            disabled={disabled}
                            aria-label={text.removeLink}
                            onClick={() => {
                              const reduceMotion =
                                typeof window !== 'undefined' &&
                                window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
                              if (reduceMotion) {
                                linkIdsRef.current = linkIdsRef.current.filter(id => id !== linkId);
                                change({
                                  ...settings,
                                  currencyLinks: settings.currencyLinks.filter((_, i) => i !== index),
                                });
                                return;
                              }
                              setError(null);
                              setExitingLinkIds(prev => (prev.includes(linkId) ? prev : [...prev, linkId]));
                              const timerId = window.setTimeout(() => {
                                const removeIndex = linkIdsRef.current.indexOf(linkId);
                                if (removeIndex >= 0) {
                                  linkIdsRef.current = linkIdsRef.current.filter(id => id !== linkId);
                                  setSettings(currentSettings =>
                                    currentSettings
                                      ? {
                                          ...currentSettings,
                                          currencyLinks: currentSettings.currencyLinks.filter((_, i) => i !== removeIndex),
                                        }
                                      : currentSettings
                                  );
                                }
                                setExitingLinkIds(prev => prev.filter(id => id !== linkId));
                              }, 280);
                              removeTimersRef.current.push(timerId);
                            }}
                          />
                        </TooltipTrigger>
                        <TooltipContent side="top">{text.removeLink}</TooltipContent>
                      </Tooltip>
                        </div>
                      </div>
                    );
                  })}
                </fieldset>
              </fieldset>

              <Separator />

              <fieldset className="grid min-w-0 gap-3 [&>[data-slot=subsection-title]]:mb-2">
                <legend className="sr-only">{text.itemTypes}</legend>
                <SubseccionTitleGroup
                  title={text.itemTypes}
                  Icon={Package}
                  balancedSpacing
                />
                <div className="grid min-w-0 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {itemTypes.map(item => (
                    <label key={item} className="flex h-9 min-w-0 cursor-pointer items-center gap-2.5 rounded-md border px-3 text-sm font-normal transition-colors hover:bg-muted/30 motion-reduce:transition-none [@media(pointer:coarse)]:min-h-11">
                      <Checkbox
                        disabled={disabled}
                        checked={settings.enabledItemTypes.includes(item)}
                        onChange={event => change({
                          ...settings,
                          enabledItemTypes: event.target.checked
                            ? [...settings.enabledItemTypes, item]
                            : settings.enabledItemTypes.filter(value => value !== item),
                        })}
                      />
                      {text[item]}
                    </label>
                  ))}
                </div>
              </fieldset>
              {mismatch ? (
                <Alert variant="destructive" className="databi-reveal">
                  <AlertCircle />
                  <AlertDescription className="w-full gap-2">
                    <p>{text.mismatch}</p>
                    <label className="flex items-start gap-2.5 text-sm font-normal text-foreground">
                      <Checkbox
                        className="mt-0.5"
                        disabled={disabled}
                        checked={confirmed}
                        onChange={event => setConfirmed(event.target.checked)}
                      />
                      {text.confirmMismatch}
                    </label>
                  </AlertDescription>
                </Alert>
              ) : null}
            </fieldset>
          </div>
        ) : null}

        {canManageRequiredParameters ? (
          <>
            <Separator />
            <RequiredParametersSectionBody companyId={companyId} state={requiredParams} />
          </>
        ) : null}

          </div>
        </div>
        {(error || stale || (showFooterSave && current && !current.error)) ? (
          <div className="mt-4 flex shrink-0 flex-col gap-3">
            {error ? (
              <DismissibleNotice
                variant="error"
                closeLabel={locale.common.close}
                onDismiss={() => setError(null)}
              >
                {error}
              </DismissibleNotice>
            ) : null}
            {stale ? (
              <div>
                <ActionButton type="button" variant="outline" color="primary" onClick={() => setAttempt(value => value + 1)}>
                  {text.reload}
                </ActionButton>
              </div>
            ) : null}
            {showFooterSave && current && !current.error ? (
              <div className="flex justify-end border-t pt-4">
                <ActionButton
                  type="submit"
                  variant="primary"
                  loading={anySaving}
                  disabled={anySaving || stale || requiredParams.hasStaleBlocked}
                  aria-busy={anySaving}
                >
                  {anySaving ? text.saving : text.save}
                </ActionButton>
              </div>
            ) : null}
          </div>
        ) : null}
      </form>
    </Card>
  );
}
