'use client';

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Building2, ChevronsUpDown } from 'lucide-react';
import { ApiError } from '@/api/apiClient';
import { getAccountCapabilitiesCached } from '@/api/authorizationService';
import { getCompanies } from '@/api/companyService';
import { AUTHZ_CACHE_TTL_MS, getScopedCached } from '@/api/scopedCache';
import type { CompanySummary } from '@ikxvxn/databi-sharedtypes';
import { LoadingState } from '@/components/ui/loading-state';
import { Spinner } from '@/components/ui/spinner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { SearchInput } from '@/components/searchInput';
import { DataPagination } from '@/components/dataPagination';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { getLocaleTexts } from '@/i18n';
import {
  clearSelectedCompany,
  selectCurrentCompanyId,
  selectSession,
  setSelectedCompany,
  upsertCompanies,
} from '@/store/authSlice';
import {
  clearStoredCurrentCompanyId,
  getEntityId,
  getStoredCurrentCompanyId,
  saveCurrentCompanyId,
} from '@/lib/utils';

const COMPANIES_PER_PAGE = 10;

export function CompanySwitcher() {
  const session = useAppSelector(selectSession);
  if (!session) return null;
  return <CompanyPicker key={`${session.user.id}:${session.expiresAt}`} />;
}

function CompanyPicker() {
  const { common, pages: { companySwitcher: text } } = getLocaleTexts();
  const dispatch = useAppDispatch();
  const session = useAppSelector(selectSession);
  const activeCompanyId = useAppSelector(selectCurrentCompanyId);
  const [companies, setCompanies] = useState<CompanySummary[]>([]);
  const [canCreateCompany, setCanCreateCompany] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const userId = session?.user.id ?? null;
  const sessionKey = session?.expiresAt ?? null;
  const companyIdsKey = session?.user.companyIds.join(',') ?? '';
  const activeCompanyIdRef = useRef(activeCompanyId);
  activeCompanyIdRef.current = activeCompanyId;
  const capabilityErrorText = text.capabilityLoadError;
  const companyListErrorText = text.companyListError;

  useEffect(() => {
    if (!userId || !sessionKey) {
      setCanCreateCompany(false);
      return;
    }

    const controller = new AbortController();
    getAccountCapabilitiesCached(`${userId}:${sessionKey}`, activeCompanyId ?? undefined, controller.signal)
      .then((capabilities) => {
        if (!controller.signal.aborted) {
          setCanCreateCompany(capabilities.canCreateCompany);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setCanCreateCompany(false);
          setError(capabilityErrorText);
        }
      });

    return () => controller.abort();
  }, [activeCompanyId, capabilityErrorText, sessionKey, userId]);

  useEffect(() => {
    if (!userId || !sessionKey) {
      setCompanies([]);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    const ids = companyIdsKey ? companyIdsKey.split(',') : [];
    const request = ids.length > 0
      ? getScopedCached(
          `companies:${userId}:${sessionKey}:${companyIdsKey}`,
          (signal) => getCompanies(ids, signal),
          { signal: controller.signal, ttlMs: AUTHZ_CACHE_TTL_MS }
        )
      : Promise.resolve([]);
    request
      .then(data => {
        if (controller.signal.aborted) return;
        setCompanies(data);
        dispatch(
          upsertCompanies(
            data
              .map((company) => ({ id: getEntityId(company), name: company.name }))
              .filter((company) => Boolean(company.id))
          )
        );
        const permittedIds = data.map(getEntityId);
        const storedId = getStoredCurrentCompanyId();
        const currentActiveId = activeCompanyIdRef.current;
        const nextId =
          currentActiveId && permittedIds.includes(currentActiveId)
            ? currentActiveId
            : storedId && permittedIds.includes(storedId)
              ? storedId
              : permittedIds[0] ?? null;

        if (nextId) {
          saveCurrentCompanyId(nextId);
          if (nextId !== currentActiveId) {
            dispatch(setSelectedCompany(nextId));
          }
        } else {
          clearStoredCurrentCompanyId();
          if (currentActiveId !== null) {
            dispatch(clearSelectedCompany());
          }
        }
      })
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            requestError instanceof ApiError
              ? requestError.message
              : companyListErrorText
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [companyIdsKey, companyListErrorText, dispatch, sessionKey, userId]);

  const selectCompany = useCallback((companyId: string) => {
    if (!companies.some(company => company.id === companyId)) return;
    saveCurrentCompanyId(companyId);
    dispatch(setSelectedCompany(companyId));
    setError(null);
    setOpen(false);
  }, [companies, dispatch]);

  const activeCompany = companies.find(company => company.id === activeCompanyId);
  const deferredSearch = useDeferredValue(search);
  const query = deferredSearch.trim().toLocaleLowerCase();
  const visibleCompanies = useMemo(
    () => companies.filter(company => company.name.toLocaleLowerCase().includes(query)),
    [companies, query]
  );
  const totalPages = Math.ceil(visibleCompanies.length / COMPANIES_PER_PAGE);
  const currentPage = Math.min(page, Math.max(totalPages, 1));
  const offset = (currentPage - 1) * COMPANIES_PER_PAGE;

  return (
    <div className="relative ml-auto flex min-w-0 items-center gap-2">
      {companies.length > 0 ? (
        <Dialog open={open} onOpenChange={next => {
          if (next) {
            setSearch('');
            setPage(1);
          }
          setOpen(next);
        }}>
          {loading ? <Spinner className="size-4" aria-label={text.loading} /> : null}
          <Building2 className="hidden size-4 shrink-0 text-muted-foreground sm:block" aria-hidden="true" />
          <span className="max-w-36 truncate text-sm sm:max-w-56">
            <span className="sr-only">{text.activeCompany}: </span>
            {activeCompany?.name ?? text.noCompany}
          </span>
          <DialogTrigger asChild>
            <Button type="button" size="icon" variant="outline" aria-label={text.chooseCompany} className="shrink-0">
              <ChevronsUpDown aria-hidden="true" />
            </Button>
          </DialogTrigger>
          <DialogContent className="general-modal-container max-h-[85vh] min-w-0 sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>{text.chooseCompany}</DialogTitle>
              <DialogDescription>{text.chooseCompanyDescription}</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="company-switcher-search">{text.searchCompany}</Label>
              <SearchInput
                id="company-switcher-search"
                type="search"
                value={search}
                onChange={value => {
                  setSearch(value);
                  setPage(1);
                }}
                placeholder={text.searchCompany}
                ariaLabel={text.searchCompany}
                clearAriaLabel={common.ariaLabels.clearSearch}
              />
            </div>
            {visibleCompanies.length === 0 ? (
              <p className="text-sm text-muted-foreground">{text.noMatchingCompanies}</p>
            ) : null}
            <ul className="grid max-h-[50vh] gap-1 overflow-y-auto">
              {visibleCompanies.slice(offset, offset + COMPANIES_PER_PAGE).map(company => (
                <li key={company.id}>
                  <Button type="button" variant={company.id === activeCompanyId ? 'secondary' : 'ghost'}
                    className="h-auto w-full justify-between gap-2 whitespace-normal text-left"
                    aria-current={company.id === activeCompanyId ? 'true' : undefined}
                    onClick={() => selectCompany(company.id)}>
                    <span className="min-w-0 break-words">{company.name}</span>
                  </Button>
                </li>
              ))}
            </ul>
            {totalPages > 1 ? (
              <DataPagination
                currentPage={currentPage}
                totalPages={totalPages}
                onPageChange={setPage}
                ariaLabel={text.pagination}
                previousText={common.previous}
                nextText={common.next}
                goToPageText={common.ariaLabels.goToPage}
              />
            ) : null}
          </DialogContent>
        </Dialog>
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
