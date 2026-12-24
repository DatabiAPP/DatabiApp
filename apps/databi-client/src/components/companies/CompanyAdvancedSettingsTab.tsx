'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Info } from 'lucide-react';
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
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadingState } from '@/components/ui/loading-state';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';

const currencies: CompanyCurrency[] = ['CRC', 'USD', 'EUR'];
const itemTypes: CompanyItemType[] = [
  'inventory', 'inventory_assembly', 'non_inventory', 'service', 'other_charge', 'group',
];

type State = { companyId: string; data?: CompanyAdvancedSettingsResponse; error?: string };

export default function CompanyAdvancedSettingsTab({
  companyId,
  canUpdate,
  onSaved,
}: {
  companyId: string;
  canUpdate: boolean;
  onSaved?: (result: CompanyAdvancedSettingsResponse) => void;
}) {
  const text = getLocaleTexts().pages.companyManagement.advancedSettings;
  const [state, setState] = useState<State | null>(null);
  const [settings, setSettings] = useState<CompanyAdvancedSettings | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [stale, setStale] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const controllerRef = useRef<AbortController | null>(null);
  const current = state?.companyId === companyId ? state : null;

  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;
    setState(null);
    setSettings(null);
    setError(null);
    setConfirmed(false);
    setSaving(false);
    setStale(false);
    getCompanyAdvancedSettings(companyId, controller.signal)
      .then(data => {
        if (controller.signal.aborted) return;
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
  const disabled = !canUpdate || saving;
  const initialLinkSource = settings && currencies.find(from =>
    settings.currencies.some(to => to !== from)
  );
  const initialLinkTarget = initialLinkSource && settings?.currencies.find(to => to !== initialLinkSource);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const signal = controllerRef.current?.signal;
    if (!settings || !current?.data || !canUpdate || saving || stale || !signal || signal.aborted) return;
    if (!settings.currencies.length || !settings.currencies.includes(settings.baseCurrency)) {
      setError(text.invalidCurrencies);
      return;
    }
    if (
      settings.currencyLinks.some(link => link.from === link.to || !settings.currencies.includes(link.to)) ||
      new Set(settings.currencyLinks.map(link => link.from)).size !== settings.currencyLinks.length
    ) {
      setError(text.invalidLinks);
      return;
    }
    if (mismatch && !confirmed) {
      setError(text.mismatch);
      return;
    }
    if (settings.consolidatedCustomer === undefined) {
      setError(text.consolidationRequired);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const payload = {
        ...settings,
        consolidatedCustomer: settings.consolidatedCustomer,
        revision: current.data.revision,
        ...(mismatch ? { confirmMismatches: true } : {}),
      };
      delete payload.sourceHomeCurrencies;
      const result = await saveCompanyAdvancedSettings(companyId, payload, signal);
      if (signal.aborted) return;
      setState({ companyId, data: result });
      setSettings(result.settings);
      setConfirmed(false);
      onSaved?.(result);
      toast.success(text.saved);
    } catch (requestError: unknown) {
      if (!signal.aborted) {
        if (requestError instanceof ApiError && requestError.code === 'COMPANY_ADVANCED_SETTINGS_STALE') {
          setStale(true);
          setError(text.stale);
        } else {
          setError(requestError instanceof ApiError ? requestError.message : text.saveError);
        }
      }
    } finally {
      if (!signal.aborted) setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{text.title}</CardTitle>
        <CardDescription>{text.description}</CardDescription>
      </CardHeader>
      <CardContent>
        {!current ? (
          <LoadingState label={text.loading} />
        ) : current.error ? (
          <div className="grid gap-3">
            <p role="alert" className="text-sm text-destructive">{current.error}</p>
            <div>
              <Button type="button" variant="outline" onClick={() => setAttempt(value => value + 1)}>
                {text.retry}
              </Button>
            </div>
          </div>
        ) : settings ? (
          <form className="grid gap-6" onSubmit={event => void save(event)}>
            {!canUpdate ? <p className="text-sm text-muted-foreground">{text.readOnly}</p> : null}
            <fieldset className="grid gap-6">
              <div className="grid max-w-md gap-2">
                <label htmlFor="advanced-source" className="text-sm font-medium">{text.source}</label>
                <Select value={settings.dataSource} disabled={disabled}>
                  <SelectTrigger id="advanced-source"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectGroup>
                    <SelectItem value="quickbooks_desktop">{text.desktop}</SelectItem>
                    <SelectItem value="quickbooks_online" disabled>{text.online}</SelectItem>
                  </SelectGroup></SelectContent>
                </Select>
              </div>
              <fieldset className="grid gap-5 border-t pt-4">
                <legend className="pr-3 text-sm font-semibold">{text.currencyGroup}</legend>
                <label className="flex items-center gap-3 text-sm font-semibold">
                  <input
                    className="size-4 accent-primary"
                    type="checkbox"
                    disabled={disabled}
                    checked={settings.multiCurrency}
                    onChange={event => change({ ...settings, multiCurrency: event.target.checked })}
                  />
                  {text.multiCurrency}
                </label>
                <div className="grid gap-5 md:grid-cols-2">
                  <fieldset className="grid gap-3">
                    <legend className="text-sm font-semibold">{text.currencies}</legend>
                    <div className="flex flex-wrap gap-4">
                      {currencies.map(currency => (
                        <label key={currency} className="flex items-center gap-2 text-sm">
                          <input
                            className="size-4 accent-primary"
                            type="checkbox"
                            disabled={disabled}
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
                  </fieldset>
                  <div className="grid gap-2">
                    <div className="flex items-center gap-2">
                      <label htmlFor="advanced-base" className="text-sm font-medium">{text.baseCurrency}</label>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button type="button" aria-label={text.baseCurrencyHelpLabel} className="text-muted-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
                            <Info className="size-4" aria-hidden="true" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent className="max-w-xs">{text.currencyHelp}</TooltipContent>
                      </Tooltip>
                    </div>
                    <Select
                      value={settings.baseCurrency}
                      disabled={disabled}
                      onValueChange={value => change({ ...settings, baseCurrency: value as CompanyCurrency })}
                    >
                      <SelectTrigger id="advanced-base"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {currencies.map(currency => <SelectItem key={currency} value={currency}>{currency}</SelectItem>)}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <fieldset className="grid gap-3">
                  <legend className="text-sm font-semibold">
                    <span className="inline-flex items-center gap-2">
                      {text.links}
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button type="button" aria-label={text.linksHelpLabel} className="text-muted-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
                            <Info className="size-4" aria-hidden="true" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent className="max-w-xs">{text.linksHelp}</TooltipContent>
                      </Tooltip>
                    </span>
                  </legend>
                  {settings.currencyLinks.map((link, index) => (
                    <div key={index} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
                      <div className="grid gap-2">
                        <label htmlFor={`advanced-link-from-${index}`} className="text-sm">{text.linkFrom}</label>
                        <Select
                          value={link.from}
                          disabled={disabled}
                          onValueChange={value => change({
                            ...settings,
                            currencyLinks: settings.currencyLinks.map((entry, i) =>
                              i === index ? { ...entry, from: value as CompanyCurrency } : entry
                            ),
                          })}
                        >
                          <SelectTrigger id={`advanced-link-from-${index}`}><SelectValue /></SelectTrigger>
                          <SelectContent><SelectGroup>
                            {currencies.map(currency => (
                              <SelectItem key={currency} value={currency} disabled={currency === link.to}>
                                {currency}
                              </SelectItem>
                            ))}
                          </SelectGroup></SelectContent>
                        </Select>
                      </div>
                      <div className="grid gap-2">
                        <label htmlFor={`advanced-link-to-${index}`} className="text-sm">{text.linkTo}</label>
                        <Select
                          value={link.to}
                          disabled={disabled}
                          onValueChange={value => change({
                            ...settings,
                            currencyLinks: settings.currencyLinks.map((entry, i) =>
                              i === index ? { ...entry, to: value as CompanyCurrency } : entry
                            ),
                          })}
                        >
                          <SelectTrigger id={`advanced-link-to-${index}`}><SelectValue /></SelectTrigger>
                          <SelectContent><SelectGroup>
                            {currencies.map(currency => (
                              <SelectItem
                                key={currency}
                                value={currency}
                                disabled={currency === link.from || !settings.currencies.includes(currency)}
                              >
                                {currency}
                              </SelectItem>
                            ))}
                          </SelectGroup></SelectContent>
                        </Select>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={disabled}
                        onClick={() => change({
                          ...settings,
                          currencyLinks: settings.currencyLinks.filter((_, i) => i !== index),
                        })}
                      >
                        {text.removeLink}
                      </Button>
                    </div>
                  ))}
                  <div>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={disabled || settings.currencyLinks.length >= 3 || !initialLinkSource || !initialLinkTarget}
                      onClick={() => {
                        if (initialLinkSource && initialLinkTarget) {
                          change({
                            ...settings,
                            currencyLinks: [...settings.currencyLinks, { from: initialLinkSource, to: initialLinkTarget }],
                          });
                        }
                      }}
                    >
                      {text.addLink}
                    </Button>
                  </div>
                </fieldset>
              </fieldset>
              <div className="grid max-w-md gap-2">
                <label htmlFor="advanced-consolidation" className="text-sm font-medium">{text.consolidation}</label>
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
              <fieldset className="grid gap-3">
                <legend className="text-sm font-semibold">{text.itemTypes}</legend>
                <p className="text-sm text-muted-foreground">{text.itemsHelp}</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {itemTypes.map(item => (
                    <label key={item} className="flex items-center gap-2 text-sm">
                      <input
                        className="size-4 accent-primary"
                        type="checkbox"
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
                <div className="grid gap-3">
                  <p className="text-sm text-destructive">{text.mismatch}</p>
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="mt-1 size-4 accent-primary"
                      disabled={disabled}
                      checked={confirmed}
                      onChange={event => setConfirmed(event.target.checked)}
                    />
                    {text.confirmMismatch}
                  </label>
                </div>
              ) : null}
            </fieldset>
            {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
            {stale ? (
              <div>
                <Button type="button" variant="outline" onClick={() => setAttempt(value => value + 1)}>
                  {text.reload}
                </Button>
              </div>
            ) : null}
            {canUpdate ? (
              <div className="flex justify-end">
                <Button type="submit" disabled={saving || stale} aria-busy={saving}>{saving ? text.saving : text.save}</Button>
              </div>
            ) : null}
          </form>
        ) : null}
      </CardContent>
    </Card>
  );
}
