'use client';

import { EmptyState } from '@/components/emptyState';
import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { reportCategoryKeys, reportsSchema } from '@/config/reportsSchema';
import { useCompanyPermissions } from '@/hooks/useCompanyPermissions';
import { getLocaleTexts } from '@/i18n';
import Link from 'next/link';
import { NotepadText } from 'lucide-react';

export default function ReportesPage() {
  const locale = getLocaleTexts();
  const pageConfig = locale.pages.reports;
  const cardsConfig = locale.pages.reports.availableReports;
  const { status, hasPermission } = useCompanyPermissions();
  const loading = status === 'idle' || status === 'loading';
  const canAccessReports =
    hasPermission('report', 'read') ||
    hasPermission('report_template', 'read') ||
    hasPermission('report_snapshot', 'read');
  const accessDenied = status === 'ready' && !canAccessReports;
  const loadError = status === 'error';

  return (
    <div className="flex flex-1 flex-col gap-4 p-4">
      <SeccionTitleGroup
        title={pageConfig.title}
        description={pageConfig.description}
        Icon={NotepadText}
      />
      {loadError || accessDenied ? (
        <Card role="alert" className="databi-reveal flex-1">
          <div className="flex flex-1 items-center justify-center py-10">
            <EmptyState
              icon={<NotepadText />}
              text={loadError ? locale.pages.authorizationAdmin.loadError : locale.pages.authorizationAdmin.denied}
            />
          </div>
        </Card>
      ) : loading ? (
        <div className="grid auto-rows-fr gap-4 sm:grid-cols-1 lg:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => (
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
          ))}
        </div>
      ) : (
        <div className="databi-reveal grid auto-rows-fr gap-4 sm:grid-cols-1 lg:grid-cols-2 xl:grid-cols-3">
          {reportCategoryKeys.map((key) => {
            const item = reportsSchema[key];
            const config = cardsConfig[key];
            const Icon = item.icon;

            return (
              <Card key={key} className="w-full flex flex-col">
                <CardHeader className="items-center flex-1">
                  <CardTitle className="text-lg flex items-center gap-4 font-semibold tracking-tight">
                    <div
                      className="flex h-12 w-12 items-center justify-center bg-secondary rounded-full"
                      aria-hidden="true"
                    >
                      <Icon className="h-6 w-6 text-[var(--databi-primary)]" />
                    </div>
                    <span className="flex-1">{config.title}</span>
                    {item.disabled ? (
                      <Badge variant="secondary">{pageConfig.comingSoon}</Badge>
                    ) : null}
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
      )}
    </div>
  );
}
