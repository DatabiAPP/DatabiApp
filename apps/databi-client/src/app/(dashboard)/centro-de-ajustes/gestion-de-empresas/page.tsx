'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Building2, LoaderCircle, Plus } from 'lucide-react';
import { toast } from 'sonner';
import type { CompanyProfileResponse, CompanySummary, PlatformCapabilitiesResponse } from '@ikxvxn/databi-sharedtypes';
import { ApiError } from '@/api/apiClient';
import { getSession } from '@/api/authService';
import { getPlatformCapabilities } from '@/api/authorizationService';
import { getCompanyById, updateCompanyProfile } from '@/api/companyService';
import { Button } from '@/components/ui/button';
import { ActionButton } from '@/components/ui/action-button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import DismissibleNotice from '@/components/feedback/DismissibleNotice';
import CompanyBusinessProfileFields, {
  EMPTY_COMPANY_BUSINESS_PROFILE,
  toCompanyBusinessProfileInput,
  validateCompanyBusinessProfile,
  type CompanyBusinessProfileFieldErrors,
  type CompanyBusinessProfileValues,
} from '@/components/companies/CompanyBusinessProfileFields';
import CompanyRequiredParametersTab from '@/components/companies/CompanyRequiredParametersTab';
import CompanyAdvancedSettingsTab from '@/components/companies/CompanyAdvancedSettingsTab';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { getLocaleTexts } from '@/i18n';
import CreateCompanyDialog from '@/components/companies/CreateCompanyDialog';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { useCompanyPermissions } from '@/hooks/useCompanyPermissions';
import { selectSession, setSelectedCompany, setSession } from '@/store/authSlice';
import { invalidateCache } from '@/store/tableViewerSlice';
import { getEntityId, saveCurrentCompanyId } from '@/lib/utils';

function CompanyManagementLoading() {
  const text = getLocaleTexts().pages.companyManagement;

  return (
    <div className="flex flex-1 flex-col gap-6 p-4" role="status" aria-busy="true">
      <span className="sr-only">{text.loading}</span>
      <div className="flex w-full flex-col gap-6">
        <div className="grid gap-2">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <Card>
          <CardHeader>
            <Skeleton className="h-5 w-56" />
            <Skeleton className="h-4 w-72 max-w-full" />
          </CardHeader>
          <CardContent className="grid gap-6">
            <div className="grid gap-4 md:grid-cols-2">
              {Array.from({ length: 8 }, (_, index) => (
                <div key={index} className="grid gap-2">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-9 w-full" />
                </div>
              ))}
            </div>
            <Skeleton className="h-9 w-28 justify-self-end" />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function getProfileValues(company: CompanyProfileResponse): CompanyBusinessProfileValues {
  const business = company.businesses?.[0];
  const companyType = String(business?.companyType ?? '');
  return {
    name: business?.name ?? '',
    companyType:
      companyType === 'fisica' || companyType === 'juridica'
        ? companyType
        : companyType === '0'
          ? 'fisica'
          : companyType === '1'
            ? 'juridica'
            : '',
    phone: business?.phone ?? '',
    idNumber: business?.idNumber ?? '',
    economicActivity: business?.economicActivity ?? '',
    provinceId: business?.geo?.provinceId ? String(business.geo.provinceId) : '',
    cantonId: business?.geo?.cantonId ? String(business.geo.cantonId) : '',
    districtId: business?.geo?.districtId ? String(business.geo.districtId) : '',
  };
}

export default function GestionDeEmpresasPage() {
  const locale = getLocaleTexts();
  const text = locale.pages.companyManagement;
  const companySwitcherText = locale.pages.companySwitcher;
  const dispatch = useAppDispatch();
  const session = useAppSelector(selectSession);
  const { companyId, status: permissionsStatus, hasPermission } = useCompanyPermissions();
  const canRead = hasPermission('company_settings', 'read');
  const canUpdate = hasPermission('company_settings', 'update');
  const userId = session?.user.id ?? null;
  const sessionKey = session?.expiresAt ?? null;
  const [capabilityState, setCapabilityState] = useState<{
    userId: string;
    sessionKey: string;
    capabilities: PlatformCapabilitiesResponse;
    error: boolean;
  } | null>(null);
  const currentCapabilityState =
    capabilityState?.userId === userId && capabilityState.sessionKey === sessionKey
      ? capabilityState
      : null;
  const canCreateCompany =
    currentCapabilityState?.capabilities.capabilities.includes('companies:create') ?? false;
  const canManageRequiredParameters =
    hasPermission('company_settings', 'manage') ||
    (currentCapabilityState?.capabilities.capabilities.includes(
      'company_required_parameters:manage'
    ) ?? false);
  const capabilityError = currentCapabilityState?.error ?? false;
  const capabilitiesLoading = Boolean(userId && sessionKey && currentCapabilityState === null);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [company, setCompany] = useState<CompanyProfileResponse | null>(null);
  const [business, setBusiness] = useState<CompanyBusinessProfileValues>(EMPTY_COMPANY_BUSINESS_PROFILE);
  const [fieldErrors, setFieldErrors] = useState<CompanyBusinessProfileFieldErrors>({});
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'profile' | 'advanced'>('profile');
  const tabsId = useId();
  const profileLoadController = useRef<AbortController | null>(null);

  useEffect(() => {
    setActiveTab('profile');
  }, [companyId]);

  useEffect(() => {
    if (!userId || !sessionKey) {
      setCapabilityState(null);
      return;
    }
    const controller = new AbortController();
    getPlatformCapabilities(controller.signal)
      .then(capabilities => {
        if (!controller.signal.aborted) {
          setCapabilityState({ userId, sessionKey, capabilities, error: false });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setCapabilityState({
            userId,
            sessionKey,
            capabilities: { capabilities: [] },
            error: true,
          });
        }
      });
    return () => controller.abort();
  }, [sessionKey, userId]);

  useEffect(() => {
    if (!companyId || permissionsStatus !== 'ready' || !canRead) {
      setCompany(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    profileLoadController.current = controller;
    setCompany(null);
    setFieldErrors({});
    setValidationAttempted(false);
    setSaveError(null);
    setSaving(false);
    setLoading(true);
    setLoadError(null);
    getCompanyById(companyId, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        setCompany(result);
        setBusiness(getProfileValues(result));
      })
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted) {
          setLoadError(requestError instanceof ApiError
            ? requestError.message
            : text.loadError);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [canRead, companyId, permissionsStatus, text.loadError]);

  const handleBusinessChange = (next: CompanyBusinessProfileValues) => {
    setBusiness(next);
    setSaveError(null);
    if (validationAttempted) {
      setFieldErrors(validateCompanyBusinessProfile(next, text));
    }
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaveError(null);
    const signal = profileLoadController.current?.signal;
    if (!canUpdate || !companyId || !company || getEntityId(company) !== companyId ||
      saving || !signal || signal.aborted) return;
    setValidationAttempted(true);
    const errors = validateCompanyBusinessProfile(business, text);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const businessProfile = toCompanyBusinessProfileInput(business);
    if (!businessProfile) {
      setFieldErrors(validateCompanyBusinessProfile(business, text));
      return;
    }

    setSaving(true);
    try {
      const updated = await updateCompanyProfile(companyId, {
        name: businessProfile.name,
        business: businessProfile,
      });
      if (signal.aborted) return;
      setCompany(updated);
      setBusiness(getProfileValues(updated));
      setFieldErrors({});
      setValidationAttempted(false);
      toast.success(text.saved);
    } catch (requestError: unknown) {
      if (!signal.aborted) {
        setSaveError(requestError instanceof ApiError ? requestError.message : text.saveError);
      }
    } finally {
      if (!signal.aborted) setSaving(false);
    }
  };

  const handleCompanyCreated = async (created: CompanySummary) => {
    const createdId = getEntityId(created);
    if (!createdId) {
      setLoadError(companySwitcherText.companyIdMissing);
      return;
    }
    saveCurrentCompanyId(createdId);
    dispatch(setSelectedCompany(createdId));
    setCreateDialogOpen(false);
    setLoadError(null);
    try {
      const refreshed = await getSession();
      if (refreshed?.session) {
        dispatch(setSession(refreshed.session));
        toast.success(companySwitcherText.companyCreated);
      }
      else setLoadError(companySwitcherText.sessionRefreshError);
    } catch {
      setLoadError(companySwitcherText.sessionRefreshError);
    }
  };

  if (capabilitiesLoading) {
    return <CompanyManagementLoading />;
  }
  if (!companyId && !canCreateCompany) {
    return <p className="p-6 text-sm text-muted-foreground">{text.companyRequired}</p>;
  }
  if (
    companyId &&
    (permissionsStatus === 'loading' ||
      permissionsStatus === 'idle' ||
      (canRead && loading))
  ) {
    return <CompanyManagementLoading />;
  }
  if (
    companyId &&
    permissionsStatus === 'error' &&
    !canCreateCompany &&
    !canManageRequiredParameters
  ) {
    return <p role="alert" className="p-6 text-sm text-destructive">{text.loadError}</p>;
  }
  if (companyId && !canRead && !canCreateCompany && !canManageRequiredParameters) {
    return <p role="alert" className="p-6 text-sm text-destructive">{text.accessDenied}</p>;
  }

  const hasBusiness = (company?.businesses?.length ?? 0) > 0;
  const showCompanyProfile = Boolean(
    companyId && canRead && company && getEntityId(company) === companyId && !loadError
  );

  return (
    <div className={`flex flex-1 flex-col gap-6 p-4 ${canCreateCompany ? 'pb-24 md:pb-4' : ''}`}>
      <div className="flex w-full flex-col gap-6">
        <SeccionTitleGroup
          title={text.title}
          description={text.description}
          Icon={Building2}
          action={canCreateCompany ? (
            <ActionButton
              responsive
              variant="primary"
              icon={<Plus />}
              type="button"
              onClick={() => setCreateDialogOpen(true)}
              aria-label={text.createCompany}
            >
              {text.createCompany}
            </ActionButton>
          ) : null}
        />
        {capabilityError ? (
          <p role="alert" className="text-sm text-destructive">{companySwitcherText.capabilityLoadError}</p>
        ) : null}
        {loadError ? <p role="alert" className="text-sm text-destructive">{loadError}</p> : null}
        {!companyId ? (
          <p className="text-sm text-muted-foreground">{text.noCompanyYet}</p>
        ) : (
          <>
            {canRead ? (
              <div role="tablist" aria-label={text.title} className="flex flex-wrap gap-2 border-b">
                {([
                  { key: 'profile', label: text.profileTab },
                  { key: 'advanced', label: text.advancedSettings.title },
                ] as const).map(({ key, label }) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    id={`${tabsId}-${key}`}
                    aria-controls={`${tabsId}-${key}-panel`}
                    aria-selected={activeTab === key}
                    tabIndex={activeTab === key ? 0 : -1}
                    onClick={() => setActiveTab(key)}
                    onKeyDown={event => {
                      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                      event.preventDefault();
                      const next = event.key === 'Home' ? 'profile' : event.key === 'End' ? 'advanced'
                        : key === 'profile' ? 'advanced' : 'profile';
                      setActiveTab(next);
                      document.getElementById(`${tabsId}-${next}`)?.focus();
                    }}
                    className={`border-b-2 px-3 py-2 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring ${
                      activeTab === key
                        ? 'border-primary text-primary'
                        : 'border-transparent text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : null}

            {!canRead && !canManageRequiredParameters ? (
              <p role="alert" className="text-sm text-destructive">{text.accessDenied}</p>
            ) : null}

            {canRead || canManageRequiredParameters ? (
              <div
                id={canRead ? `${tabsId}-advanced-panel` : undefined}
                role={canRead ? 'tabpanel' : undefined}
                aria-labelledby={canRead ? `${tabsId}-advanced` : undefined}
                hidden={canRead && activeTab !== 'advanced'}
              >
                <div className="grid gap-6">
                  {!canRead ? <h2 className="text-lg font-semibold">{text.advancedSettings.title}</h2> : null}
                  {canRead ? (
                    <CompanyAdvancedSettingsTab
                      key={`advanced-${companyId}`}
                      companyId={companyId}
                      canUpdate={canUpdate}
                      onSaved={(result) => {
                        for (const source of result.sources) {
                          dispatch(invalidateCache({ dbId: source.id }));
                        }
                      }}
                    />
                  ) : null}
                  {canManageRequiredParameters ? (
                    <CompanyRequiredParametersTab key={`required-${companyId}`} companyId={companyId} />
                  ) : null}
                </div>
              </div>
            ) : null}

            {canRead ? (
              <section
                id={`${tabsId}-profile-panel`}
                role="tabpanel"
                aria-labelledby={`${tabsId}-profile`}
                hidden={activeTab !== 'profile'}
              >
                {activeTab === 'profile' ? (
                  <>
                    {showCompanyProfile && company ? (
                      !hasBusiness && !canUpdate ? (
                        <p className="text-sm text-muted-foreground">{text.noProfile}</p>
                      ) : (
                        <Card>
                          <CardHeader>
                            <CardTitle>{company.name}</CardTitle>
                          </CardHeader>
                          <CardContent>
                            {!canUpdate ? (
                              <p className="mb-4 text-sm text-muted-foreground">{text.readOnly}</p>
                            ) : null}
                            <form noValidate className="grid gap-6" onSubmit={event => void save(event)}>
                              <section className="grid gap-3">
                                <h3 className="text-sm font-semibold">{text.businessProfile}</h3>
                                <CompanyBusinessProfileFields
                                  value={business}
                                  onChange={handleBusinessChange}
                                  errors={fieldErrors}
                                  disabled={!canUpdate || saving}
                                />
                              </section>
                              {canUpdate ? (
                                <>
                                  {saveError ? (
                                    <DismissibleNotice
                                      variant="error"
                                      closeLabel={text.closeNotice}
                                      onDismiss={() => setSaveError(null)}
                                    >
                                      {saveError}
                                    </DismissibleNotice>
                                  ) : null}
                                  <div className="flex justify-end">
                                    <Button type="submit" disabled={saving} aria-busy={saving}>
                                      {saving ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
                                      {saving ? text.saving : text.save}
                                    </Button>
                                  </div>
                                </>
                              ) : null}
                            </form>
                          </CardContent>
                        </Card>
                      )
                    ) : null}
                    {showCompanyProfile && company && company.businesses.length > 1 ? (
                      <Card>
                        <CardHeader>
                          <CardTitle>{text.additionalBusinesses}</CardTitle>
                          <CardDescription>{text.additionalBusinessesDescription}</CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-3 md:grid-cols-2">
                          {company.businesses.slice(1).map(business => {
                            const companyType = String(business.companyType ?? '');
                            const companyTypeLabel =
                              companyType === 'fisica' || companyType === '0'
                                ? text.physicalPerson
                                : companyType === 'juridica' || companyType === '1'
                                  ? text.legalPerson
                                  : null;

                            return (
                              <article
                                key={String(business._id)}
                                className="grid content-start gap-3 rounded-lg border p-4"
                              >
                                <h3 className="font-semibold">{business.name}</h3>
                                <dl className="grid gap-2 text-sm">
                                  {companyTypeLabel ? (
                                    <div>
                                      <dt className="text-muted-foreground">{text.companyType}</dt>
                                      <dd>{companyTypeLabel}</dd>
                                    </div>
                                  ) : null}
                                  {business.phone ? (
                                    <div>
                                      <dt className="text-muted-foreground">{text.phone}</dt>
                                      <dd>{business.phone}</dd>
                                    </div>
                                  ) : null}
                                  {business.idNumber ? (
                                    <div>
                                      <dt className="text-muted-foreground">{text.idNumber}</dt>
                                      <dd>{business.idNumber}</dd>
                                    </div>
                                  ) : null}
                                  {business.economicActivity ? (
                                    <div>
                                      <dt className="text-muted-foreground">{text.economicActivity}</dt>
                                      <dd>{business.economicActivity}</dd>
                                    </div>
                                  ) : null}
                                </dl>
                              </article>
                            );
                          })}
                        </CardContent>
                      </Card>
                    ) : null}
                  </>
                ) : null}
              </section>
            ) : null}
          </>
        )}
      </div>
      <CreateCompanyDialog
        open={createDialogOpen && canCreateCompany}
        onOpenChange={setCreateDialogOpen}
        onCreated={handleCompanyCreated}
      />
    </div>
  );
}
