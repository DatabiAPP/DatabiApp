import { SidebarProvider, SidebarInset } from '@/components/ui/sidebar';
import { AppNavbar } from '@/components/sideBar/appNavbar';
import { AppHeader } from '@/components/appHeader';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="h-svh overflow-hidden [--header-height:calc(--spacing(14))]">
      <SidebarProvider className="flex h-full flex-col">
        <AppHeader />
        <div className="flex flex-1 overflow-hidden">
          <AppNavbar />
          <SidebarInset className="overflow-auto">{children}</SidebarInset>
        </div>
      </SidebarProvider>
    </div>
  );
}
