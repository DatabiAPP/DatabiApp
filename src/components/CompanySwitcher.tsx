'use client';

import { useCallback, useEffect, useState } from 'react';
import { Plus, Building2 } from 'lucide-react';
import { ApiError } from '@/api/apiClient';
import { getSession } from '@/api/authService';
import { getPlatformCapabilities } from '@/api/authorizationService';
import { addCompany, getCompanies } from '@/api/companyService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { getLocaleTexts } from '@/i18n';
import {
  clearSelectedCompany,
  selectCurrentCompanyId,
  selectSession,
  setSelectedCompany,
  setSession,
} from '@/store/authSlice';
import {
  clearStoredCurrentCompanyId,
  getEntityId,
  getStoredCurrentCompanyId,
  saveCurrentCompanyId,
} from '@/lib/utils';
import type { ICompany } from '@ikxvxn/databi-sharedtypes';

export function CompanySwitcher() {
  const text = getLocaleTexts().pages.companySwitcher;
  const dispatch = useAppDispatch();
  const session = useAppSelector(selectSession);
  const activeCompanyId = useAppSelector(selectCurrentCompanyId);
  const [companies, setCompanies] = useState<ICompany[]>([]);
  const [canCreateCompany, setCanCreateCompany] = useState(false);
  const [loading, setLoading] = useState(false);
  const [createFormOpen, setCreateFormOpen] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const companyIdsKey = session?.user.companyIds.join(',') ?? '';

  useEffect(() => {
    if (!session) {
      setCompanies([]);
      setCanCreateCompany(false);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setNotice(null);

    getPlatformCapabilities(controller.signal)
      .then(({ capabilities }) => {
        if (!controller.signal.aborted) {
          setCanCreateCompany(capabilities.includes('companies:create'));
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setCanCreateCompany(false);
          setError(text.capabilityLoadError);
        }
      });

    const ids = companyIdsKey ? companyIdsKey.split(',') : [];
    const request = ids.length > 0
      ? getCompanies(ids, controller.signal)
      : Promise.resolve([]);
    request
      .then(data => {
        if (controller.signal.aborted) return;
        setCompanies(data);
        const permittedIds = data.map(getEntityId);
        const storedId = getStoredCurrentCompanyId();
        const nextId =
          activeCompanyId && permittedIds.includes(activeCompanyId)
            ? activeCompanyId
            : storedId && permittedIds.includes(storedId)
              ? storedId
              : permittedIds[0] ?? null;

        if (nextId) {
          saveCurrentCompanyId(nextId);
          dispatch(setSelectedCompany(nextId));
        } else {
          clearStoredCurrentCompanyId();
          dispatch(clearSelectedCompany());
        }
      })
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            requestError instanceof ApiError
              ? requestError.message
              : text.companyListError
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [activeCompanyId, companyIdsKey, dispatch, session, text]);

  const selectCompany = useCallback((companyId: string) => {
    if (!companyId) return;
    saveCurrentCompanyId(companyId);
    dispatch(setSelectedCompany(companyId));
    setError(null);
    setNotice(null);
  }, [dispatch]);

  const createCompany = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = companyName.trim();
    if (!canCreateCompany || !name || creating) return;

    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      const created = await addCompany(name);
      const createdId = getEntityId(created);
      if (!createdId) throw new Error(text.companyIdMissing);

      setCompanies(current => [
        ...current.filter(company => getEntityId(company) !== createdId),
        created,
      ]);
      saveCurrentCompanyId(createdId);
      dispatch(setSelectedCompany(createdId));
      setCompanyName('');
      setCreateFormOpen(false);

      const refreshed = await getSession();
      if (refreshed?.session) dispatch(setSession(refreshed.session));
      else setError(text.sessionRefreshError);
      setNotice(text.companyCreated);
    } catch (requestError: unknown) {
      setError(
        requestError instanceof ApiError
          ? requestError.message
          : requestError instanceof Error
            ? requestError.message
            : text.companyCreateError
      );
    } finally {
      setCreating(false);
    }
  };

  if (!session) return null;

  return (
    <div className="relative ml-auto flex min-w-0 items-center gap-2">
      {companies.length > 0 ? (
        <label className="flex min-w-0 items-center gap-2">
          <Building2 className="hidden size-4 shrink-0 text-muted-foreground sm:block" />
          <span className="sr-only">{text.activeCompany}</span>
          <select
            aria-label={text.activeCompany}
            className="h-9 max-w-52 rounded-md border bg-background px-2 text-sm sm:max-w-64"
            value={companies.some(company => getEntityId(company) === activeCompanyId) ? activeCompanyId ?? '' : ''}
            disabled={loading}
            onChange={event => selectCompany(event.target.value)}
          >
            {companies.map(company => {
              const id = getEntityId(company);
              return <option key={id} value={id}>{company.name}</option>;
            })}
          </select>
        </label>
      ) : (
        <span className="max-w-44 whitespace-normal text-right text-xs leading-tight text-muted-foreground sm:max-w-56 sm:text-sm">
          {loading
            ? text.loading
            : canCreateCompany
              ? text.noCompany
              : text.noCompanyContactAdmin}
        </span>
      )}

      {canCreateCompany ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-expanded={createFormOpen}
          aria-label={text.createCompany}
          onClick={() => {
            setCreateFormOpen(open => !open);
            setError(null);
            setNotice(null);
          }}
        >
          <Plus className="size-4" />
          <span className="hidden sm:inline">{text.createCompany}</span>
        </Button>
      ) : null}

      {createFormOpen && canCreateCompany ? (
        <form
          onSubmit={createCompany}
          className="absolute right-0 top-full z-[60] mt-2 flex w-72 flex-col gap-3 rounded-md border bg-popover p-4 text-popover-foreground shadow-lg"
        >
          <label className="grid gap-2 text-sm">
            {text.companyName}
            <Input
              autoFocus
              required
              maxLength={200}
              value={companyName}
              onChange={event => setCompanyName(event.target.value)}
            />
          </label>
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={creating}
              onClick={() => setCreateFormOpen(false)}
            >
              {text.cancel}
            </Button>
            <Button type="submit" size="sm" disabled={creating || !companyName.trim()}>
              {creating ? text.creating : text.createCompany}
            </Button>
          </div>
        </form>
      ) : null}

      {!createFormOpen && error ? (
        <span role="alert" className="max-w-40 truncate text-xs text-destructive sm:max-w-56">
          {error}
        </span>
      ) : null}
      {!createFormOpen && notice ? (
        <span role="status" className="max-w-40 truncate text-xs text-green-700 sm:max-w-56">
          {notice}
        </span>
      ) : null}
    </div>
  );
}
