'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { selectCurrentUser, setSelectedCompany, setSession, upsertCompanies } from '@/store/authSlice';
import { getSession } from '@/api/authService';
import { getCompanies } from '@/api/companyService';
import { getAccountCapabilities } from '@/api/authorizationService';
import CreateCompanyDialog from '@/components/companies/CreateCompanyDialog';
import type { CompanySummary } from '@ikxvxn/databi-sharedtypes';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { cn, getEntityId, saveCurrentCompanyId } from '@/lib/utils';
import { getLocaleTexts } from '@/i18n';
import { Briefcase, Plus } from 'lucide-react';
import { CenteredMessage } from '@/components/databi/CenteredMessage';

const t = getLocaleTexts().pages.businessSelector;

export default function BusinessSelectorForm() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const user = useAppSelector(selectCurrentUser);

  const [companies, setCompanies] = useState<CompanySummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [canCreateCompany, setCanCreateCompany] = useState(false);
  const [capabilitiesLoaded, setCapabilitiesLoaded] = useState(false);
  const [capabilityError, setCapabilityError] = useState<string | null>(null);

  const [showCreateCompanyForm, setShowCreateCompanyForm] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setCapabilitiesLoaded(false);
    getAccountCapabilities(undefined, controller.signal)
      .then((capabilities) => {
        if (!controller.signal.aborted) {
          setCanCreateCompany(capabilities.canCreateCompany);
          setCapabilitiesLoaded(true);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setCapabilityError(t.permissionLoadError);
          setCanCreateCompany(false);
          setCapabilitiesLoaded(true);
        }
      });
    return () => controller.abort();
  }, [user?.id]);

  const fetchCompanies = useCallback(async () => {
    if (!capabilitiesLoaded) {
      setLoading(true);
      return;
    }
    if (!user?.companyIds?.length) {
      setCompanies([]);
      setShowCreateCompanyForm(canCreateCompany);
      setLoading(false);
      return;
    }
    // Si solo hay una empresa, usamos el id ya conocido (companyIds) directamente,
    // sin depender del campo id/_id que devuelva getCompanies().
    if (user.companyIds.length === 1 && !canCreateCompany) {
      saveCurrentCompanyId(user.companyIds[0]);
      dispatch(setSelectedCompany(user.companyIds[0]));
      router.push('/inicio');
      setLoading(false);
      return;
    }
    try {
      const data = await getCompanies(user.companyIds);
      setCompanies(data);
      dispatch(
        upsertCompanies(
          data
            .map((company) => ({ id: getEntityId(company), name: company.name }))
            .filter((company) => Boolean(company.id))
        )
      );
      if (data.length === 0 && canCreateCompany) setShowCreateCompanyForm(true);
      if (data.length === 1) setSelectedId(getEntityId(data[0]));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al cargar los negocios');
    } finally {
      setLoading(false);
    }
  }, [user?.companyIds, canCreateCompany, capabilitiesLoaded, dispatch, router]);

  useEffect(() => {
    fetchCompanies();
  }, [fetchCompanies]);

  const handleConfirm = useCallback(() => {
    if (!selectedId) return;
    saveCurrentCompanyId(selectedId);
    dispatch(setSelectedCompany(selectedId));
    router.push('/inicio');
  }, [selectedId, dispatch, router]);

  const handleCompanyCreated = useCallback(async (created: CompanySummary) => {
    const createdId = getEntityId(created);
    if (!createdId) {
      setError(t.companyIdMissing);
      return;
    }

    setCompanies(current => [
      ...current.filter(company => getEntityId(company) !== createdId),
      { id: createdId, name: created.name },
    ]);
    dispatch(upsertCompanies([{ id: createdId, name: created.name }]));
    setSelectedId(createdId);
    saveCurrentCompanyId(createdId);
    dispatch(setSelectedCompany(createdId));
    setShowCreateCompanyForm(false);

    try {
      const refreshed = await getSession();
      if (refreshed?.session) dispatch(setSession(refreshed.session));
      else setError(t.sessionRefreshError);
    } catch {
      setError(t.sessionRefreshError);
    }

    if (companies.length === 0) router.push('/inicio');
  }, [companies.length, dispatch, router]);

  return (
    <div className="flex flex-1 flex-col justify-center m-4">
      <div className="w-full max-w-lg mx-auto min-h-[530px] flex flex-col">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-white text-3xl font-semibold">{t.title}</h1>
          <p className="text-white text-sm mt-3 leading-relaxed min-h-[3rem]">{t.subtitle}</p>
        </div>

        {canCreateCompany && !loading && !showCreateCompanyForm ? (
          <div className="mb-6">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowCreateCompanyForm(true)}
            >
              <Plus className="size-4" />
              {t.createNewCompany}
            </Button>
          </div>
        ) : null}
        <CreateCompanyDialog
          open={showCreateCompanyForm && canCreateCompany && !loading}
          onOpenChange={setShowCreateCompanyForm}
          onCreated={handleCompanyCreated}
        />

        {/* Contenido principal */}
        <div className="flex-1">
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <Spinner className="size-8 text-white" />
            </div>
          ) : companies.length === 0 ? (
            <CenteredMessage text={t.empty} icon={<Briefcase />} />
          ) : (
            <div className="flex flex-col gap-3">
              {companies.map((c) => {
                const id = getEntityId(c);
                return (
                  <button
                    key={id}
                    type="button"
                    className={cn('option-card', selectedId === id && 'option-card-active')}
                    onClick={() => setSelectedId(id)}
                  >
                    {c.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div>
          {error && (
            <p className="auth-hint-error-text text-xs font-medium" role="alert">
              {error}
            </p>
          )}
          {capabilityError ? (
            <p className="auth-hint-error-text text-xs font-medium" role="alert">
              {capabilityError}
            </p>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex justify-end mt-6">
          <Button
            type="button"
            className="btn-primary px-8"
            onClick={handleConfirm}
            disabled={!selectedId || loading}
          >
            {t.continue}
          </Button>
        </div>
      </div>
    </div>
  );
}
