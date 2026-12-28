'use client';

import { NotepadText } from 'lucide-react';
import { REPORTS_PATH } from '@/config/navbarSchema';
import { AppPermissionNavItem } from '@/components/sideBar/AppPermissionNavItem';
import { useCompanyPermissions } from '@/hooks/useCompanyPermissions';
import { getLocaleTexts } from '@/i18n';

export function AppReportsNavLink({
  permissions,
}: {
  permissions: ReturnType<typeof useCompanyPermissions>;
}) {
  const locale = getLocaleTexts();
  const { hasPermission, status } = permissions;
  const canReadReports =
    hasPermission('report', 'read') ||
    hasPermission('report_template', 'read') ||
    hasPermission('report_snapshot', 'read');

  return (
    <AppPermissionNavItem
      status={status}
      canAccess={canReadReports}
      href={REPORTS_PATH}
      label={locale.pages.reports.title}
      Icon={NotepadText}
    />
  );
}
