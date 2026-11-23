'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { selectCurrentUser, setSelectedCompany } from '@/store/authSlice';
import { getCompanies, addCompany } from '@/api/companyService';
import { getPlatformCapabilities } from '@/api/authorizationService';
import type { ICompany } from '@ikxvxn/databi-sharedtypes';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Input } from '@/components/ui/input';
import { cn, getEntityId, saveCurrentCompanyId } from '@/lib/utils';
import { getLocaleTexts } from '@/i18n';
import { Briefcase, Plus } from 'lucide-react';
import { CenteredMessage } from '@/components/databi/CenteredMessage';

const t = getLocaleTexts().pages.businessSelector;

export default function BusinessSelectorForm() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const user = useAppSelector(selectCurrentUser);

  const [companies, setCompanies] = useState<ICompany[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [canCreateCompany, setCanCreateCompany] = useState(false);
  const [capabilitiesLoaded, setCapabilitiesLoaded] = useState(false);
  const [capabilityError, setCapabilityError] = useState<string | null>(null);

  const [newCompanyName, setNewCompanyName] = useState('');
  const [showCreateCompanyForm, setShowCreateCompanyForm] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setCapabilitiesLoaded(false);
    getPlatformCapabilities(controller.signal)
      .then(({ capabilities }) => {
        if (!controller.signal.aborted) {
          setCanCreateCompany(capabilities.includes('companies:create'));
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

  const handleCreateCompany = useCallback(async () => {
    if (!newCompanyName.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const created = await addCompany(newCompanyName.trim());
      setNewCompanyName('');
      const createdId = getEntityId(created);
      if (!createdId) throw new Error(t.companyIdMissing);

      // Si era su primera empresa, seleccionarla y entrar al dashboard.
      if (companies.length === 0) {
        saveCurrentCompanyId(createdId);
        dispatch(setSelectedCompany(createdId));
        router.push('/inicio');
        return;
      }

      setCompanies((prev) => [...prev, created]);
      setShowCreateCompanyForm(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al crear negocio');
    } finally {
      setCreating(false);
    }
  }, [newCompanyName, companies.length, dispatch, router]);

  return (
    <div className="flex flex-1 flex-col justify-center m-4">
      <div className="w-full max-w-lg mx-auto min-h-[530px] flex flex-col">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-white text-3xl font-semibold">{t.title}</h1>
          <p className="text-white text-sm mt-3 leading-relaxed min-h-[3rem]">{t.subtitle}</p>
        </div>

        {canCreateCompany && !loading && (companies.length === 0 || showCreateCompanyForm) ? (
          <div className="mb-6 flex gap-2">
            <Input
              placeholder={t.companyName}
              className="auth-input flex-1"
              value={newCompanyName}
              onChange={(e) => setNewCompanyName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreateCompany()}
              disabled={creating}
            />
            <Button
              type="button"
              className="btn-secondary"
              onClick={handleCreateCompany}
              disabled={!newCompanyName.trim() || creating}
            >
              {creating ? <Spinner className="size-4" /> : <Plus className="size-4" />}
            </Button>
            {companies.length > 0 ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowCreateCompanyForm(false);
                  setNewCompanyName('');
                }}
                disabled={creating}
              >
                {t.cancelCreateCompany}
              </Button>
            ) : null}
          </div>
        ) : canCreateCompany && !loading ? (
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
