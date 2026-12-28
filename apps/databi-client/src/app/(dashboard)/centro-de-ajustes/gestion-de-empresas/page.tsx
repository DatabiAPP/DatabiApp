'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Building2, Info } from 'lucide-react';
import { toast } from 'sonner';
import type { AccountCapabilitiesResponse, CompanyProfileResponse, CompanySummary } from '@ikxvxn/databi-sharedtypes';
import { ApiError } from '@/api/apiClient';
import { getSession } from '@/api/authService';
import { getAccountCapabilitiesCached } from '@/api/authorizationService';
import { getCompanyById, updateCompanyProfile } from '@/api/companyService';
import { ActionButton } from '@/components/ui/action-button';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import DismissibleNotice from '@/components/feedback/DismissibleNotice';
import DetailField from '@/components/appModals/DetailField';
import { EmptyState } from '@/components/emptyState';
import CompanyBusinessProfileFields, {
  EMPTY_COMPANY_BUSINESS_PROFILE,
  toCompanyBusinessProfileInput,
  validateCompanyBusinessProfile,
  type CompanyBusinessProfileFieldErrors,
  type CompanyBusinessProfileValues,
} from '@/components/companies/CompanyBusinessProfileFields';
import CompanyRequiredParametersTab from '@/components/companies/CompanyRequiredParametersTab';
import CompanyAdvancedSettingsTab from '@/components/companies/CompanyAdvancedSettingsTab';
import { SeccionTitleGroup, SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { getLocaleTexts } from '@/i18n';
import CreateCompanyDialog from '@/components/companies/CreateCompanyDialog';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { useCompanyPermissions } from '@/hooks/useCompanyPermissions';
import { selectSession, setSelectedCompany, setSession } from '@/store/authSlice';
import { selectAuthzInvalidationTick } from '@/store/authzSlice';
import { invalidateCache } from '@/store/tableViewerSlice';
import { getEntityId, saveCurrentCompanyId } from '@/lib/utils';

function CompanyManagementLoading() {
  const text = getLocaleTexts().pages.companyManagement;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 p-4" role="status" aria-busy="true">
      <span className="sr-only">{text.loading}</span>
      <div className="flex min-h-0 w-full flex-1 flex-col gap-4">
        <SeccionTitleGroup title={text.title} description={text.description} Icon={Building2} />
        <div className="flex flex-wrap gap-2 border-b" aria-hidden="true">
          <span className="border-b-2 border-primary px-3 py-2 text-sm font-medium text-primary">
            {text.profileTab}
          </span>
          <span className="border-b-2 border-transparent px-3 py-2 text-sm font-medium text-muted-foreground">
            {text.advancedSettings.title}
          </span>
        </div>
        <Card className="min-w-0 flex-1 gap-4 p-4">
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-[var(--databi-primary)]" aria-hidden="true" />
            <h3 className="text-base font-semibold tracking-tight text-foreground">
              {text.profileTab}
            </h3>
          </div>
          <Separator />
          <div className="grid min-w-0 gap-4">
            <div className="grid min-w-0 gap-4 md:grid-cols-2">
              <div className="grid gap-1.5">
                <span className="text-sm font-medium leading-none">{text.businessName}</span>
                <Skeleton className="h-9 w-full" />
              </div>
              <div className="grid gap-1.5">
                <span className="text-sm font-medium leading-none">{text.companyType}</span>
                <Skeleton className="h-9 w-full" />
              </div>
              <div className="grid gap-1.5">
                <span className="text-sm font-medium leading-none">{text.phone}</span>
                <Skeleton className="h-9 w-full" />
              </div>
              <div className="grid gap-1.5">
                <span className="text-sm font-medium leading-none">{text.idNumber}</span>
                <Skeleton className="h-9 w-full" />
              </div>
            </div>
            <div className="grid min-w-0 gap-4 md:grid-cols-3">
              <div className="grid gap-1.5">
                <span className="text-sm font-medium leading-none">{text.province}</span>
                <Skeleton className="h-9 w-full" />
              </div>
              <div className="grid gap-1.5">
                <span className="text-sm font-medium leading-none">{text.canton}</span>
                <Skeleton className="h-9 w-full" />
              </div>
              <div className="grid gap-1.5">
                <span className="text-sm font-medium leading-none">{text.district}</span>
                <Skeleton className="h-9 w-full" />
              </div>
            </div>
            <div className="grid gap-1.5">
              <span className="text-sm font-medium leading-none">{text.economicActivity}</span>
              <Skeleton className="h-16 w-full" />
            </div>
          </div>
          <div className="mt-auto flex justify-end border-t pt-4">
            <Skeleton className="h-9 w-24" />
          </div>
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
  const authzTick = useAppSelector(selectAuthzInvalidationTick);
  const [capabilityState, setCapabilityState] = useState<{
    userId: string;
    sessionKey: string;
    companyId: string | null;
    capabilities: AccountCapabilitiesResponse;
    error: boolean;
  } | null>(null);
  const currentCapabilityState =
    capabilityState?.userId === userId &&
    capabilityState.sessionKey === sessionKey &&
    capabilityState.companyId === (companyId ?? null)
      ? capabilityState
      : null;
  const canCreateCompany = currentCapabilityState?.capabilities.canCreateCompany ?? false;
  const canManageRequiredParameters = hasPermission('company_settings', 'manage');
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
  const [advancedTabVisited, setAdvancedTabVisited] = useState(false);
  const profileLoadController = useRef<AbortController | null>(null);

  useEffect(() => {
    setActiveTab('profile');
    setAdvancedTabVisited(false);
  }, [companyId]);

  useEffect(() => {
    if (!userId || !sessionKey) {
      setCapabilityState(null);
      return;
    }
    const targetCompanyId = companyId ?? null;
    const controller = new AbortController();
    getAccountCapabilitiesCached(
      `${userId}:${sessionKey}`,
      targetCompanyId ?? undefined,
      controller.signal
    )
      .then(capabilities => {
        if (!controller.signal.aborted) {
          setCapabilityState({
            userId,
            sessionKey,
            companyId: targetCompanyId,
            capabilities,
            error: false,
          });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setCapabilityState({
            userId,
            sessionKey,
            companyId: targetCompanyId,
            capabilities: {
              isOrganizationOwner: false,
              canCreateCompany: false,
              canManageRoles: false,
              canManageUsers: false,
              canManageOtherCompanies: false,
            },
            error: true,
          });
        }
      });
    return () => controller.abort();
  }, [authzTick, companyId, sessionKey, userId]);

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

  const handleFieldBlur = (field: keyof CompanyBusinessProfileValues) => {
    if (!business[field].trim() && !validationAttempted) return;
    const errors = validateCompanyBusinessProfile(business, text);
    setFieldErrors(prev => ({ ...prev, [field]: errors[field] }));
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaveError(null);
    const form = event.currentTarget;
    const signal = profileLoadController.current?.signal;
    if (!canUpdate || !companyId || !company || getEntityId(company) !== companyId ||
      saving || !signal || signal.aborted) return;
    setValidationAttempted(true);
    const errors = validateCompanyBusinessProfile(business, text);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      requestAnimationFrame(() => {
        form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      });
      return;
    }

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

  if (!userId || capabilitiesLoading) {
    return <CompanyManagementLoading />;
  }
  if (
    companyId &&
    (permissionsStatus === 'loading' ||
      permissionsStatus === 'idle' ||
      (canRead && loading))
  ) {
    return <CompanyManagementLoading />;
  }
  if (!companyId && !canCreateCompany) {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-4 p-4">
        <SeccionTitleGroup title={text.title} description={text.description} Icon={Building2} />
        <Card className="databi-reveal flex-1">
          <CardContent className="flex flex-1 items-center justify-center py-10">
            <EmptyState icon={<Building2 />} text={text.companyRequired} />
          </CardContent>
        </Card>
      </div>
    );
  }
  if (
    companyId &&
    permissionsStatus === 'error' &&
    !canCreateCompany &&
    !canManageRequiredParameters
  ) {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-4 p-4">
        <SeccionTitleGroup title={text.title} description={text.description} Icon={Building2} />
        <Card className="databi-reveal p-4">
          <p role="alert" className="text-sm text-destructive">{text.loadError}</p>
        </Card>
      </div>
    );
  }
  if (companyId && !canRead && !canCreateCompany && !canManageRequiredParameters) {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-4 p-4">
        <SeccionTitleGroup title={text.title} description={text.description} Icon={Building2} />
        <Card className="databi-reveal flex-1">
          <CardContent className="flex flex-1 items-center justify-center py-10">
            <EmptyState icon={<Building2 />} text={text.accessDenied} />
          </CardContent>
        </Card>
      </div>
    );
  }

  const hasBusiness = (company?.businesses?.length ?? 0) > 0;
  const showCompanyProfile = Boolean(
    companyId && canRead && company && getEntityId(company) === companyId && !loadError
  );

  return (
    <div className={`flex min-h-0 flex-1 flex-col gap-4 p-4 ${canCreateCompany ? 'pb-20 md:pb-4' : ''}`}>
      <div className="flex min-h-0 w-full flex-1 flex-col gap-4">
        <SeccionTitleGroup
          title={text.title}
          description={text.description}
          Icon={Building2}
          action={canCreateCompany ? (
            <ActionButton
              responsive
              variant="primary"
              icon={<Building2 />}
              type="button"
              onClick={() => setCreateDialogOpen(true)}
              aria-label={text.createCompany}
            >
              {text.createAction}
            </ActionButton>
          ) : null}
        />
        {capabilityError ? (
          <DismissibleNotice
            variant="error"
            closeLabel={locale.common.close}
            onDismiss={() => setCapabilityState(prev => prev ? { ...prev, error: false } : prev)}
          >
            {companySwitcherText.capabilityLoadError}
          </DismissibleNotice>
        ) : null}
        {loadError ? (
          <DismissibleNotice
            variant="error"
            closeLabel={locale.common.close}
            onDismiss={() => setLoadError(null)}
          >
            {loadError}
          </DismissibleNotice>
        ) : null}
        {!companyId ? (
          <Card className="databi-reveal flex-1">
            <CardContent className="flex flex-1 items-center justify-center py-10">
              <EmptyState icon={<Building2 />} text={text.noCompanyYet} />
            </CardContent>
          </Card>
        ) : (
          <>
            {canRead ? (
              <Tabs
                value={activeTab}
                onValueChange={value => {
                  const next = value as 'profile' | 'advanced';
                  if (next === 'advanced') setAdvancedTabVisited(true);
                  setActiveTab(next);
                }}
                className="min-h-0 flex-1"
              >
                <TabsList aria-label={text.title}>
                  <TabsTrigger value="profile">{text.profileTab}</TabsTrigger>
                  <div className="inline-flex items-center gap-1">
                    <TabsTrigger value="advanced">{text.advancedSettings.title}</TabsTrigger>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label={text.advancedSettings.title}
                          className="rounded-sm p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                        >
                          <Info className="size-4" aria-hidden="true" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" align="start" sideOffset={6} className="max-w-xs">
                        {text.advancedSettings.description}
                      </TooltipContent>
                    </Tooltip>
                  </div>
                </TabsList>

                <TabsContent value="advanced" forceMount={advancedTabVisited} className="flex min-h-0 flex-1 flex-col">
                  {advancedTabVisited || activeTab === 'advanced' ? (
                    <div className="flex min-h-0 flex-1 flex-col">
                      <CompanyAdvancedSettingsTab
                        key={`advanced-${companyId}`}
                        companyId={companyId}
                        canUpdate={canUpdate}
                        canManageRequiredParameters={canManageRequiredParameters}
                        onSaved={(result) => {
                          for (const source of result.sources) {
                            dispatch(invalidateCache({ dbId: source.id }));
                          }
                        }}
                      />
                    </div>
                  ) : null}
                </TabsContent>

                <TabsContent value="profile" className="flex min-h-0 flex-1 flex-col">
                  <div className="flex min-h-0 flex-1 flex-col gap-4">
                    {showCompanyProfile && company ? (
                      !hasBusiness && !canUpdate ? (
                        <Card className="databi-reveal flex-1">
                          <CardContent className="flex flex-1 items-center justify-center py-10">
                            <EmptyState icon={<Building2 />} text={text.noProfile} />
                          </CardContent>
                        </Card>
                      ) : (
                        <Card className="databi-reveal min-w-0 flex-1 gap-4 p-4 [&>[data-slot=subsection-title]]:mb-1">
                          <SubseccionTitleGroup
                            title={company.name}
                            Icon={Building2}
                            balancedSpacing
                          />
                          <Separator />
                          {!canUpdate ? (
                            <p className="text-sm text-muted-foreground">{text.readOnly}</p>
                          ) : null}
                          <form noValidate className="flex min-w-0 flex-1 flex-col gap-4" onSubmit={event => void save(event)}>
                            <CompanyBusinessProfileFields
                              value={business}
                              onChange={handleBusinessChange}
                              onFieldBlur={handleFieldBlur}
                              errors={fieldErrors}
                              disabled={!canUpdate || saving}
                            />
                            {canUpdate ? (
                              <>
                                {saveError ? (
                                  <DismissibleNotice
                                    variant="error"
                                    closeLabel={locale.common.close}
                                    onDismiss={() => setSaveError(null)}
                                  >
                                    {saveError}
                                  </DismissibleNotice>
                                ) : null}
                                <div className="mt-auto flex justify-end border-t pt-4">
                                  <ActionButton
                                    type="submit"
                                    variant="primary"
                                    loading={saving}
                                    disabled={saving}
                                    aria-busy={saving}
                                  >
                                    {saving ? text.saving : text.save}
                                  </ActionButton>
                                </div>
                              </>
                            ) : null}
                          </form>
                        </Card>
                      )
                    ) : null}
                    {showCompanyProfile && company && company.businesses.length > 1 ? (
                      <Card className="min-w-0 gap-4 p-4 [&>[data-slot=subsection-title]]:mb-1">
                        <SubseccionTitleGroup
                          title={text.additionalBusinesses}
                          description={text.additionalBusinessesDescription}
                          Icon={Building2}
                          balancedSpacing
                        />
                        <Separator />
                        <div className="grid min-w-0 gap-3 md:grid-cols-2">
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
                                <div className="grid gap-3 sm:grid-cols-2">
                                  {companyTypeLabel ? (
                                    <DetailField label={text.companyType} value={companyTypeLabel} />
                                  ) : null}
                                  {business.phone ? (
                                    <DetailField label={text.phone} value={business.phone} />
                                  ) : null}
                                  {business.idNumber ? (
                                    <DetailField label={text.idNumber} value={business.idNumber} />
                                  ) : null}
                                  {business.economicActivity ? (
                                    <DetailField label={text.economicActivity} value={business.economicActivity} />
                                  ) : null}
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      </Card>
                    ) : null}
                  </div>
                </TabsContent>
              </Tabs>
            ) : !canManageRequiredParameters ? (
              <Card className="databi-reveal flex-1">
                <CardContent className="flex flex-1 items-center justify-center py-10">
                  <EmptyState icon={<Building2 />} text={text.accessDenied} />
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-4">
                <CompanyRequiredParametersTab key={`required-${companyId}`} companyId={companyId} />
              </div>
            )}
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
