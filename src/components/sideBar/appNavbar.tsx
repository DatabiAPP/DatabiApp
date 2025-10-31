import { AppNavbarContent } from '@/components/sideBar/appNavbarContent';
import { AppSidebarContentSecondary } from '@/components/sideBar/appSidebarContentSecondary';
import { AppSidebarUser } from './appSidebarUser';
import { Separator } from '@/components/ui/separator';
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader } from '@/components/ui/sidebar';
import { SIDEBAR_DATA } from './sidebarConfig';
import { getLocaleTexts } from '@/i18n';
import { navbarSchema } from '@/config/navbarSchema';

export function AppNavbar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const locale = getLocaleTexts();

  return (
    <Sidebar
      collapsible="offcanvas"
      className="top-(--header-height) h-[calc(100svh-var(--header-height))]!"
      {...props}
    >
      <SidebarHeader className="flex items-center">DATABI</SidebarHeader>
      <SidebarContent>
        <AppNavbarContent
          navbarLocaleItems={locale.navbar.main}
          navbarConfigItems={navbarSchema.main}
        />
      </SidebarContent>
      <SidebarFooter>
        <AppSidebarContentSecondary items={SIDEBAR_DATA.sideSecondary} />
        <Separator />
        <AppSidebarUser user={SIDEBAR_DATA.user} />
      </SidebarFooter>
    </Sidebar>
  );
}
