'use client';

import { useCallback, useEffect, useState } from 'react';
import { Building2 } from 'lucide-react';
import { ApiError } from '@/api/apiClient';
import { getPlatformCapabilities } from '@/api/authorizationService';
import { getCompanies } from '@/api/companyService';
import type { CompanySummary } from '@ikxvxn/databi-sharedtypes';
import { LoadingState } from '@/components/ui/loading-state';
import { Spinner } from '@/components/ui/spinner';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { getLocaleTexts } from '@/i18n';
import {
  clearSelectedCompany,
  selectCurrentCompanyId,
  selectSession,
  setSelectedCompany,
} from '@/store/authSlice';
import {
  clearStoredCurrentCompanyId,
  getEntityId,
  getStoredCurrentCompanyId,
  saveCurrentCompanyId,
} from '@/lib/utils';

export function CompanySwitcher() {
  const text = getLocaleTexts().pages.companySwitcher;
  const dispatch = useAppDispatch();
  const session = useAppSelector(selectSession);
  const activeCompanyId = useAppSelector(selectCurrentCompanyId);
  const [companies, setCompanies] = useState<CompanySummary[]>([]);
  const [canCreateCompany, setCanCreateCompany] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
  }, [dispatch]);

  if (!session) return null;

  return (
    <div className="relative ml-auto flex min-w-0 items-center gap-2">
      {companies.length > 0 ? (
        <>
          {loading ? <Spinner className="size-4" aria-label={text.loading} /> : null}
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
        </>
      ) : (
        loading ? (
          <LoadingState
            label={text.loading}
            className="max-w-44 justify-end text-right text-xs leading-tight sm:max-w-56 sm:text-sm"
          />
        ) : (
          <span className="max-w-44 whitespace-normal text-right text-xs leading-tight text-muted-foreground sm:max-w-56 sm:text-sm">
            {canCreateCompany ? text.noCompany : text.noCompanyContactAdmin}
          </span>
        )
      )}

      {error ? (
        <span role="alert" className="max-w-40 truncate text-xs text-destructive sm:max-w-56">
          {error}
        </span>
      ) : null}
    </div>
  );
}
