import { SidebarProvider, SidebarInset } from '@/components/ui/sidebar';
import { AppNavbar } from '@/components/sideBar/appNavbar';
import { AppHeader } from '@/components/appHeader';
import AppDataSync from '@/components/appData/AppDataSync';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="h-svh overflow-hidden">
      <SidebarProvider className="flex h-full flex-col">
        <AppHeader />
        <div className="flex flex-1 overflow-hidden">
          <AppDataSync />
          <AppNavbar />
          <SidebarInset className="overflow-auto px-2 [scrollbar-gutter:stable]">{children}</SidebarInset>
        </div>
      </SidebarProvider>
    </div>
  );
}
