'use client';

import { LOG_CATEGORY_PERMISSION } from '@ikxvxn/databi-sharedtypes';
import Link from 'next/link';
import { ScrollText } from 'lucide-react';
import { SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
import { useCompanyPermissions } from '@/hooks/useCompanyPermissions';
import { getLocaleTexts } from '@/i18n';

const CATEGORY_PERMISSIONS = Object.values(LOG_CATEGORY_PERMISSION);

export function AppLogsNavLink() {
  const locale = getLocaleTexts();
  const { hasPermission, status } = useCompanyPermissions();
  const canReadLogs = CATEGORY_PERMISSIONS.some(action => hasPermission('log', action));

  if (status !== 'ready' || !canReadLogs) return null;

  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild size="sm">
        <Link href="/registros-de-actividad" className="navbar-item">
          <ScrollText aria-hidden="true" />
          <span>{locale.pages.activityRecords.title}</span>
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}
