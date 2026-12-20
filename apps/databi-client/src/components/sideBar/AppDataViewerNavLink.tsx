'use client';

import { List } from 'lucide-react';
import { DATA_VIEWER_PATH } from '@/config/navbarSchema';
import { AppPermissionNavItem } from '@/components/sideBar/AppPermissionNavItem';
import { useCompanyPermissions } from '@/hooks/useCompanyPermissions';
import { getLocaleTexts } from '@/i18n';

export function AppDataViewerNavLink({
  permissions,
}: {
  permissions: ReturnType<typeof useCompanyPermissions>;
}) {
  const locale = getLocaleTexts();
  const { hasPermission, status } = permissions;

  return (
    <AppPermissionNavItem
      status={status}
      canAccess={hasPermission('data_viewer', 'read')}
      href={DATA_VIEWER_PATH}
      label={locale.pages.dataViewer.title}
      Icon={List}
    />
  );
}
