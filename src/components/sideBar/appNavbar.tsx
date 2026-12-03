import Image from 'next/image';
import Link from 'next/link';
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

export function AppNavbar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const locale = getLocaleTexts();
  return (
    <Sidebar
      collapsible="offcanvas"
      className="sidebar-divider top-(--header-height) h-[calc(100svh-var(--header-height))]!"
      {...props}
    >
      <SidebarHeader className="flex items-center pt-[var(--header-height)]">
        <Link href="/inicio" className="cursor-pointer">
          <Image
            src="/databilogodark.svg"
            className="select-none"
            alt="Databi logo"
            width={120}
            height={100}
            priority
          />
        </Link>
      </SidebarHeader>
      <SidebarContent />
      <SidebarFooter>
        <AppNavbarContentSecondary
          localeItems={locale.navbar.secondaryMenu}
          configItems={navbarSchema.secondaryMenu}
          customMenuItems={{ activityRecords: <AppLogsNavLink /> }}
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
