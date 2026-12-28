'use client';

import { usePathname } from 'next/navigation';
import { Fragment } from 'react';
import { getLocaleTexts } from '@/i18n';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';

export function getBreadcrumbLabel(
  pathname: string,
  segment: string,
  locale: ReturnType<typeof getLocaleTexts>
) {
  const normalizedPathname = pathname.replace(/\/+$/, '') || '/';
  if (normalizedPathname === '/registros-de-actividad' && segment === 'registros-de-actividad') {
    return locale.pages.activityRecords.title;
  }
  if (
    normalizedPathname === '/centro-de-ajustes/retencion-de-registros-de-actividad' &&
    segment === 'retencion-de-registros-de-actividad'
  ) {
    return locale.pages.logRetention.title;
  }

  const segmentLabels: Record<string, string> = {
    inicio: locale.common.navigation.home,
    'centro-de-ajustes': locale.pages.configurationCenter.title,
    'gestion-de-empresas': locale.pages.companyManagement.title,
    'fuentes-de-datos': locale.pages.dataSources.title,
    parametros: locale.pages.parameters.title,
    usuarios: locale.pages.authorizationAdmin.usersTitle,
    'roles-y-permisos': locale.pages.authorizationAdmin.rolesAndPermissionsTitle,
    'gestion-de-usuarios': locale.pages.authorizationAdmin.usersTitle,
    'roles-de-usuario': locale.pages.authorizationAdmin.rolesTitle,
    'matriz-de-permisos': locale.pages.authorizationAdmin.matrixTitle,
    reportes: locale.pages.reports.title,
    clientes: 'Clientes',
    articulos: locale.pages.reports.availableReports.articles.title,
    'registros-de-actividad': locale.pages.activityRecords.title,
    'retencion-de-registros-de-actividad': locale.pages.logRetention.title,
    cuenta: locale.pages.account.title,
  };

  if (segmentLabels[segment]) {
    return segmentLabels[segment];
  }

  const label = segment.replace(/-/g, ' ');
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function DynamicBreadcrumb() {
  const pathname = usePathname();
  const locale = getLocaleTexts();
  const pathSegments = pathname.split('/').filter(Boolean);

  const isHome =
    pathSegments.length === 0 || (pathSegments.length === 1 && pathSegments[0] === 'inicio');

  return (
    <Breadcrumb className="hidden sm:block">
      <BreadcrumbList>
        {isHome ? (
          <BreadcrumbItem>
            <BreadcrumbPage>{locale.common.navigation.home}</BreadcrumbPage>
          </BreadcrumbItem>
        ) : (
          <>
            <BreadcrumbItem>
              <BreadcrumbLink href="/inicio">{locale.common.navigation.home}</BreadcrumbLink>
            </BreadcrumbItem>
            {pathSegments.map((segment, index) => {
              const href = `/${pathSegments.slice(0, index + 1).join('/')}`;
              const isLast = index === pathSegments.length - 1;
              const label = getBreadcrumbLabel(pathname, segment, locale);

              return (
                <Fragment key={href}>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    {isLast ? (
                      <BreadcrumbPage>{label}</BreadcrumbPage>
                    ) : (
                      <BreadcrumbLink href={href}>{label}</BreadcrumbLink>
                    )}
                  </BreadcrumbItem>
                </Fragment>
              );
            })}
          </>
        )}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
