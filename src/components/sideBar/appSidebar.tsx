import { AppSidebarContent } from '@/components/sideBar/appSidebarContent';
import { AppSidebarContentSecondary } from '@/components/sideBar/appSidebarContentSecondary';
import { AppSidebarUser } from './appSidebarUser';
import { Separator } from '@/components/ui/separator';
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader } from '@/components/ui/sidebar';
import { SIDEBAR_DATA } from './sidebarConfig';
export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  return (
    <Sidebar
      collapsible="offcanvas"
      className="top-(--header-height) h-[calc(100svh-var(--header-height))]!"
      {...props}
    >
      <SidebarHeader className="flex items-center">DATABI</SidebarHeader>
      <SidebarContent>
        <AppSidebarContent items={SIDEBAR_DATA.sideMain} />
      </SidebarContent>
      <SidebarFooter>
        <AppSidebarContentSecondary items={SIDEBAR_DATA.sideSecondary} />
        <Separator />
        <AppSidebarUser user={SIDEBAR_DATA.user} />
      </SidebarFooter>
    </Sidebar>
  );
}
