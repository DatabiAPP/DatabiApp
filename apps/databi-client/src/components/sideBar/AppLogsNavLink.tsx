'use client';

import { LOG_CATEGORY_PERMISSION } from '@ikxvxn/databi-sharedtypes';
import { ScrollText } from 'lucide-react';
import { AppPermissionNavItem } from '@/components/sideBar/AppPermissionNavItem';
import { useCompanyPermissions } from '@/hooks/useCompanyPermissions';
import { getLocaleTexts } from '@/i18n';

const CATEGORY_PERMISSIONS = Object.values(LOG_CATEGORY_PERMISSION);

export function AppLogsNavLink({
  permissions,
}: {
  permissions: ReturnType<typeof useCompanyPermissions>;
}) {
  const locale = getLocaleTexts();
  const { hasPermission, status } = permissions;
  const canReadLogs = CATEGORY_PERMISSIONS.some(action => hasPermission('log', action));

  return (
    <AppPermissionNavItem
      status={status}
      canAccess={canReadLogs}
      href="/registros-de-actividad"
      label={locale.pages.activityRecords.title}
      Icon={ScrollText}
    />
  );
}
