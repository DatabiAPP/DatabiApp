'use client';

import Image from 'next/image';
import { AppNavbarContentSecondary } from '@/components/sideBar/appNavbarContentSecondary';
import { AppNavbarUserInfo } from './appNavbarUserInfo';
import { Separator } from '@/components/ui/separator';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
} from '@/components/ui/sidebar';
import { getLocaleTexts } from '@/i18n';
import { navbarSchema } from '@/config/navbarSchema';
import { AppLogsNavLink } from './AppLogsNavLink';
import { AppDataViewerNavLink } from './AppDataViewerNavLink';
import { AppReportsNavLink } from './AppReportsNavLink';
import { useCompanyPermissions } from '@/hooks/useCompanyPermissions';

export function AppNavbar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const locale = getLocaleTexts();
  const permissions = useCompanyPermissions();
  return (
    <Sidebar
      collapsible="offcanvas"
      className="sidebar-divider top-(--header-height) h-[calc(100svh-var(--header-height))]!"
      {...props}
    >
      <SidebarHeader className="flex items-center pt-[var(--header-height)]">
        <Image
          src="/databilogodark.svg"
          className="select-none"
          alt="Databi logo"
          width={120}
          height={100}
          priority
        />
      </SidebarHeader>
      <SidebarContent />
      <SidebarFooter>
        <AppNavbarContentSecondary
          localeItems={locale.navbar.secondaryMenu}
          configItems={navbarSchema.secondaryMenu}
          loading={!permissions.userId || permissions.status === 'loading'}
          customMenuItems={{
            dataViewer: <AppDataViewerNavLink permissions={permissions} />,
            reports: <AppReportsNavLink permissions={permissions} />,
            activityRecords: <AppLogsNavLink permissions={permissions} />,
          }}
        />
        <Separator />
        <AppNavbarUserInfo
          user={{ name: locale.navbar.currentSession, email: '' }}
          localeItems={locale.navbar.userMenu}
        />
      </SidebarFooter>
    </Sidebar>
  );
}
