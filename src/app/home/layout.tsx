import { SidebarProvider, SidebarInset } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/sideBar/appSidebar';
import { AppHeader } from '@/components/appHeader';
import { ChartBarInteractive } from '@/components/chart';
import { InsigtCard } from '@/components/insightCard';
import { TableDemo } from '@/components/table';
import { getLocaleTexts } from '@/i18n';

export default function Layout({ children }: { children: React.ReactNode }) {
  const locale = getLocaleTexts();

  return (
    <div className="[--header-height:calc(--spacing(14))]">
      <SidebarProvider className="flex flex-col">
        <AppHeader />
        <div className="flex flex-1">
          <AppSidebar />
          <SidebarInset>
            <div className="flex flex-1 flex-col gap-4 p-4">
              <div className="grid auto-rows-min gap-4 lg:grid-cols-3">
                <div className="flex-1 lg:col-span-1">
                  <div className="grid h-full gap-4 ">
                    <div className="flex-1">
                      <InsigtCard />
                    </div>
                    <div className="flex-1 ">
                      <InsigtCard />
                    </div>
                    <div className="flex-1 ">
                      <InsigtCard />
                    </div>
                  </div>
                </div>
                <div className="flex-1  lg:col-span-2">
                  <ChartBarInteractive />
                </div>
              </div>
              <div className="bg-muted min-h-[100vh] flex-1 rounded-xl md:min-h-min">
                <TableDemo />
              </div>
            </div>
          </SidebarInset>
        </div>
      </SidebarProvider>
    </div>
  );
}
