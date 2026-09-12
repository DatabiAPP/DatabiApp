import Image from 'next/image';
import Link from 'next/link';
import { AppNavbarContent } from '@/components/sideBar/appNavbarContent';
import { AppNavbarContentSecondary } from '@/components/sideBar/appNavbarContentSecondary';
import { AppNavbarUserInfo } from './appNavbarUserInfo';
import { Separator } from '@/components/ui/separator';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
} from '@/components/ui/sidebar';
import { SIDEBAR_DATA } from './sidebarMockup';
import { getLocaleTexts } from '@/i18n';
import { navbarSchema } from '@/config/navbarSchema';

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
      <SidebarContent>
        <AppNavbarContent localeItems={locale.navbar.main} configItems={navbarSchema.main} />
      </SidebarContent>
      <SidebarFooter>
        <AppNavbarContentSecondary
          localeItems={locale.navbar.secondaryMenu}
          configItems={navbarSchema.secondaryMenu}
        />
        <Separator />
        <AppNavbarUserInfo user={SIDEBAR_DATA.user} localeItems={locale.navbar.userMenu} />
      </SidebarFooter>
    </Sidebar>
  );
}
