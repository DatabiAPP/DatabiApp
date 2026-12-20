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
            <BreadcrumbPage>Inicio</BreadcrumbPage>
          </BreadcrumbItem>
        ) : (
          <>
            <BreadcrumbItem>
              <BreadcrumbLink href="/inicio">Inicio</BreadcrumbLink>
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
