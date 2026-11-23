'use client';

import { useEffect, useState } from 'react';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import {
  configurationCenterSchema,
  type ConfigurationCenterItem,
} from '@/config/configurationCenterShema';
import { getLocaleTexts } from '@/i18n';
import Link from 'next/link';
import { Cog } from 'lucide-react';
import { useAppSelector } from '@/hooks/useStore';
import { selectCurrentCompanyId } from '@/store/authSlice';
import { getCompanyPermissions, getPlatformCapabilities } from '@/api/authorizationService';
import type {
  CompanyPermissionsResponse,
  PlatformCapabilitiesResponse,
} from '@ikxvxn/databi-sharedtypes';

export default function CentroDeAjustesPage() {
  const locale = getLocaleTexts();
  const pageConfig = locale.pages.configurationCenter;
  const cardsConfig = locale.configurationCenter;
  const companyId = useAppSelector(selectCurrentCompanyId);
  const [capabilities, setCapabilities] = useState<PlatformCapabilitiesResponse | null>(null);
  const [permissions, setPermissions] = useState<CompanyPermissionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(false);
    const companyRequest = companyId
      ? getCompanyPermissions(companyId, controller.signal).catch(() => null)
      : Promise.resolve(null);
    Promise.all([getPlatformCapabilities(controller.signal), companyRequest])
      .then(([platform, company]) => {
        if (controller.signal.aborted) return;
        setCapabilities(platform);
        setPermissions(company);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [companyId]);

  const canShowItem = (key: string) => {
    if (key === 'userManagement') return capabilities?.capabilities.includes('users:manage') ?? false;
    if (key === 'userRoles') {
      return (
        (capabilities?.capabilities.includes('users:manage') ?? false) &&
        (permissions?.permissions.some(
          permission => permission.resource === 'company_membership' && permission.action === 'assign'
        ) ?? false)
      );
    }
    if (key === 'permissionMatrix') {
      return capabilities?.capabilities.includes('policy:manage') ?? false;
    }
    if (key === 'dataSources') {
      return permissions?.permissions.some(
        permission => permission.resource === 'data_source' && permission.action === 'create'
      ) ?? false;
    }
    if (key === 'parameters') {
      return permissions?.permissions.some(
        permission =>
          permission.resource === 'virtual_parameter' && permission.action === 'read'
      ) ?? false;
    }
    return true;
  };

  return (
    <div className="flex flex-1 flex-col gap-4 p-4">
      <SeccionTitleGroup title={pageConfig.title} description={pageConfig.description} Icon={Cog} />
      {loadError ? (
        <p role="alert" className="text-sm text-destructive">
          {locale.pages.authorizationAdmin.loadError}
        </p>
      ) : null}
      <div className="grid auto-rows-fr gap-4 sm:grid-cols-1 lg:grid-cols-2 xl:grid-cols-3">
        {loading || loadError
          ? null
          : configurationCenterSchema.filter(item => canShowItem(item.key)).map((item: ConfigurationCenterItem) => {
          const config = cardsConfig.find(card => card.key === item.key);
          if (!config) return null;
          const Icon = item.icon;

          return (
            <Card key={item.key} className="w-full flex flex-col">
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
