'use client';

import { useEffect, useId, useState } from 'react';
import { currencyDefinitions, normalizeCurrencyCode, type CurrencyCode, type SourceHomeCurrencyResponse } from '@ikxvxn/databi-sharedtypes';
import { ApiError } from '@/api/apiClient';
import { getSourceHomeCurrency, saveSourceHomeCurrency } from '@/api/externalDbService';
import { getLocaleTexts } from '@/i18n';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { LoadingState } from '@/components/ui/loading-state';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export default function SourceHomeCurrencyField({ sourceId, canUpdate }: { sourceId?: string; canUpdate: boolean }) {
  const fieldId = useId();
  const locale = getLocaleTexts();
  const text = locale.pages.dataSources.modal.ui;
  const [data, setData] = useState<SourceHomeCurrencyResponse | null>(null);
  const [currency, setCurrency] = useState<CurrencyCode | ''>('');
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!sourceId) return;
    const controller = new AbortController();
    setData(null);
    setCurrency('');
    setConfirmed(false);
    setError(null);
    setStale(false);
    setSaved(false);
    getSourceHomeCurrency(sourceId, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setData(result);
      setCurrency(result.currency ?? '');
    }).catch(() => {
      if (!controller.signal.aborted) setError(text.sourceCurrencyLoadError);
    });
    return () => controller.abort();
  }, [sourceId, attempt, text.sourceCurrencyLoadError]);

  if (!sourceId) return <p className="text-sm text-muted-foreground">{text.sourceCurrencyAfterCreate}</p>;

  const mismatch = !!data && !!currency && currency !== data.baseCurrency;
  const canEdit = canUpdate && !data?.detected;
  async function save() {
    if (!sourceId || !data || !canEdit || saving || stale) return;
    if (!currency) { setError(text.sourceCurrencyRequired); return; }
    if (mismatch && !confirmed) { setError(text.sourceCurrencyConfirmRequired); return; }
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const result = await saveSourceHomeCurrency(sourceId, {
        currency, revision: data.revision, ...(mismatch ? { confirmMismatch: true } : {}),
      });
      setData(result);
      setCurrency(result.currency ?? '');
      setConfirmed(false);
      setSaved(true);
    } catch (requestError: unknown) {
      if (requestError instanceof ApiError && requestError.status === 409) {
        setStale(true);
        setError(text.sourceCurrencyStale);
      } else {
        setError(text.sourceCurrencySaveError);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={`${fieldId}-currency`}>{text.sourceCurrencyLabel}</Label>
      {!data && !error ? <LoadingState label={locale.pages.companyManagement.loading} /> : data && (
        <>
          {data.detected && <p className="text-sm text-muted-foreground">{text.sourceCurrencyDetected}</p>}
          <Select value={currency} onValueChange={value => {
            setCurrency(normalizeCurrencyCode(value) ?? '');
            setConfirmed(false);
            setError(null);
            setSaved(false);
          }} disabled={!canEdit || saving || stale}>
            <SelectTrigger
              id={`${fieldId}-currency`}
              aria-invalid={error === text.sourceCurrencyRequired || undefined}
              aria-describedby={error ? `${fieldId}-error` : undefined}
            ><SelectValue placeholder={text.sourceCurrencyPlaceholder} /></SelectTrigger>
            <SelectContent><SelectGroup>{currencyDefinitions.map(item => (
              <SelectItem key={item.code} value={item.code}>{item.code}</SelectItem>
            ))}</SelectGroup></SelectContent>
          </Select>
          {mismatch && canEdit && (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-muted-foreground">{text.sourceCurrencyMismatch}</p>
              <div className="flex items-center gap-2">
                <Checkbox
                  id={`${fieldId}-confirm`}
                  checked={confirmed}
                  onChange={(event) => setConfirmed(event.target.checked)}
                  disabled={saving || stale}
                />
                <Label htmlFor={`${fieldId}-confirm`}>{text.sourceCurrencyConfirm}</Label>
              </div>
            </div>
          )}
          {canEdit && <div><Button type="button" onClick={save} disabled={saving || stale}>{text.sourceCurrencySave}</Button></div>}
        </>
      )}
      {error && <p id={`${fieldId}-error`} role="alert" className="text-sm text-destructive">{error}</p>}
      {saved && <p role="status" className="text-sm text-muted-foreground">{text.sourceCurrencySaved}</p>}
      {(stale || (!data && error)) && <div><Button type="button" variant="outline" onClick={() => setAttempt(value => value + 1)}>{text.sourceCurrencyReload}</Button></div>}
    </div>
  );
}
