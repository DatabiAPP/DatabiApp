'use client';

import { useEffect, useState } from 'react';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/emptyState';
import { Skeleton } from '@/components/ui/skeleton';
import {
  configurationCenterSchema,
  type ConfigurationCenterItem,
} from '@/config/configurationCenterShema';
import { getLocaleTexts } from '@/i18n';
import Link from 'next/link';
import { Cog } from 'lucide-react';
import { useAppSelector } from '@/hooks/useStore';
import { getAccountCapabilitiesCached } from '@/api/authorizationService';
import type { AccountCapabilitiesResponse } from '@ikxvxn/databi-sharedtypes';
import { useCompanyPermissions } from '@/hooks/useCompanyPermissions';
import { selectAuthzInvalidationTick } from '@/store/authzSlice';

const EMPTY_CAPABILITIES: AccountCapabilitiesResponse = {
  isOrganizationOwner: false,
  canCreateCompany: false,
  canManageRoles: false,
  canManageUsers: false,
  canManageOtherCompanies: false,
};

export default function CentroDeAjustesPage() {
  const locale = getLocaleTexts();
  const pageConfig = locale.pages.configurationCenter;
  const cardsConfig = locale.configurationCenter;
  const { companyId, status: permissionsStatus, hasPermission } = useCompanyPermissions();
  const session = useAppSelector(state => state.auth.session);
  const authzTick = useAppSelector(selectAuthzInvalidationTick);
  const userId = session?.user.id ?? null;
  const sessionKey = session?.expiresAt ?? null;
  const [capabilityState, setCapabilityState] = useState<{
    sessionKey: string;
    userId: string;
    companyId: string | null;
    capabilities: AccountCapabilitiesResponse;
    error: boolean;
  } | null>(null);
  const currentCapabilityState =
    capabilityState?.sessionKey === sessionKey &&
    capabilityState.userId === userId &&
    capabilityState.companyId === (companyId ?? null)
      ? capabilityState
      : null;
  const capabilities = currentCapabilityState?.capabilities ?? null;
  const loading =
    !userId ||
    currentCapabilityState === null ||
    (Boolean(companyId) && permissionsStatus === 'loading');
  const loadError =
    (currentCapabilityState?.error ?? false) || (Boolean(companyId) && permissionsStatus === 'error');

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
      .then(result => {
        if (controller.signal.aborted) return;
        setCapabilityState({
          sessionKey,
          userId,
          companyId: targetCompanyId,
          capabilities: result,
          error: false,
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setCapabilityState({
            sessionKey,
            userId,
            companyId: targetCompanyId,
            capabilities: EMPTY_CAPABILITIES,
            error: true,
          });
        }
      });
    return () => controller.abort();
  }, [authzTick, companyId, sessionKey, userId]);

  const canShowItem = (key: string) => {
    if (key === 'users') {
      return (capabilities?.canManageUsers ?? false) || hasPermission('company_membership', 'read');
    }
    if (key === 'rolesAndPermissions') {
      return capabilities?.canManageRoles ?? false;
    }
    if (key === 'companyManagement') {
      return (
        hasPermission('company_settings', 'read') ||
        hasPermission('company_settings', 'manage') ||
        (capabilities?.canCreateCompany ?? false)
      );
    }
    if (key === 'dataSources') {
      return (
        hasPermission('data_source', 'read') ||
        hasPermission('data_source', 'create') ||
        hasPermission('data_source', 'update') ||
        hasPermission('data_source', 'sync') ||
        hasPermission('data_source', 'delete')
      );
    }
    if (key === 'parameters') {
      return hasPermission('virtual_parameter', 'read');
    }
    if (key === 'logsRetention') {
      return hasPermission('log', 'read_retention');
    }
    return true;
  };

  return (
    <div className="flex flex-1 flex-col gap-4 p-4">
      <SeccionTitleGroup title={pageConfig.title} description={pageConfig.description} Icon={Cog} />
      {loadError ? (
        <Card role="alert" className="databi-reveal flex-1">
          <CardContent className="flex flex-1 items-center justify-center py-10">
            <EmptyState icon={<Cog />} text={locale.pages.authorizationAdmin.loadError} />
          </CardContent>
        </Card>
      ) : null}
      {loading && !loadError ? (
        <span role="status" className="sr-only">{locale.common.ariaLabels.loading}</span>
      ) : null}
      <div className="grid auto-rows-fr gap-4 sm:grid-cols-1 lg:grid-cols-2 xl:grid-cols-3">
        {loadError
          ? null
          : loading
          ? Array.from({ length: 3 }, (_, index) => (
            <Card key={index} aria-hidden="true" className="flex w-full flex-col">
              <CardHeader className="flex-1 gap-4">
                <div className="flex items-center gap-4">
                  <Skeleton className="h-12 w-12 shrink-0 rounded-full" />
                  <Skeleton className="h-5 w-36" />
                </div>
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-3/4" />
              </CardHeader>
              <CardFooter className="pt-0 mt-auto">
                <Skeleton className="h-9 w-full" />
              </CardFooter>
            </Card>
          ))
          : configurationCenterSchema.filter(item => canShowItem(item.key)).map((item: ConfigurationCenterItem) => {
          const config = cardsConfig.find(card => card.key === item.key);
          if (!config) return null;
          const Icon = item.icon;

          return (
            <Card key={item.key} className="databi-reveal w-full flex flex-col">
              <CardHeader className="items-center flex-1">
                <CardTitle className="text-lg flex items-center gap-4 font-semibold tracking-tight">
                  <div
                    className="flex h-12 w-12 items-center justify-center bg-secondary rounded-full"
                    aria-hidden="true"
                  >
                    <Icon className="h-6 w-6 text-[var(--databi-primary)]" />
                  </div>
                  <span>{config.title}</span>
                </CardTitle>
                <CardDescription className="mt-3 mb-6 text-sm text-muted-foreground">
                  {config.description}
                </CardDescription>
              </CardHeader>
              <CardFooter className="pt-0 mt-auto">
                {item.disabled ? (
                  <div className="btn-primary w-full btn-disabled flex items-center justify-center">
                    {config.actionLabel}
                  </div>
                ) : (
                  <Button asChild className="btn-primary w-full">
                    <Link href={item.href} aria-label={`${config.actionLabel}: ${config.title}`}>
                      {config.actionLabel}
                    </Link>
                  </Button>
                )}
              </CardFooter>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
