'use client';

import { Separator } from '@/components/ui/separator';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { DynamicBreadcrumb } from '@/components/dynamicBreadcrumb';
import { CompanySwitcher } from '@/components/CompanySwitcher';
export function AppHeader() {
  return (
    <header className="bg-[var(--card)] sticky top-0 z-50 flex w-full items-center border-b">
      <div className="flex h-(--header-height) w-full items-center gap-2 px-4">
        <SidebarTrigger className="h-8 w-8" />
        <Separator orientation="vertical" className="mr-2 h-4" />
        <DynamicBreadcrumb />
        <CompanySwitcher />
      </div>
    </header>
  );
}
