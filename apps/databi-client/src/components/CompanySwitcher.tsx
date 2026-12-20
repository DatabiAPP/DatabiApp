'use client';

import { useCallback, useEffect, useState } from 'react';
import { Building2, ChevronsUpDown } from 'lucide-react';
import { ApiError } from '@/api/apiClient';
import { getPlatformCapabilities } from '@/api/authorizationService';
import { getCompanies } from '@/api/companyService';
import type { CompanySummary } from '@ikxvxn/databi-sharedtypes';
import { LoadingState } from '@/components/ui/loading-state';
import { Spinner } from '@/components/ui/spinner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { DataPagination } from '@/components/dataPagination';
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
    if (!companies.some(company => company.id === companyId)) return;
    saveCurrentCompanyId(companyId);
    dispatch(setSelectedCompany(companyId));
    setError(null);
    setOpen(false);
  }, [companies, dispatch]);

  const activeCompany = companies.find(company => company.id === activeCompanyId);
  const query = search.trim().toLocaleLowerCase();
  const visibleCompanies = companies.filter(company => company.name.toLocaleLowerCase().includes(query));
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
            <Input aria-label={text.searchCompany} placeholder={text.searchCompany} value={search}
              onChange={event => {
                setSearch(event.target.value);
                setPage(1);
              }} />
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
