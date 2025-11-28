import { SidebarProvider, SidebarInset } from '@/components/ui/sidebar';
import { AppNavbar } from '@/components/sideBar/appNavbar';
import { AppHeader } from '@/components/appHeader';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="[--header-height:calc(--spacing(14))]">
      <SidebarProvider className="flex flex-col">
        <AppHeader />
        <div className="flex flex-1">
          <AppNavbar />
          <SidebarInset>{children}</SidebarInset>
        </div>
      </SidebarProvider>
    </div>
  );
}
