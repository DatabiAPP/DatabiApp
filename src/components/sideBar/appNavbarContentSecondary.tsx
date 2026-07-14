import * as React from 'react';
import Link from 'next/link';
import { type NavbarLocaleItem, type NavbarConfigItem } from '@/config/navbarSchema';
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar';

export function AppNavbarContentSecondary({
  localeItems,
  configItems,
}: {
  localeItems: NavbarLocaleItem[];
  configItems: NavbarConfigItem[];
} & React.ComponentPropsWithoutRef<typeof SidebarGroup>) {
  return (
    <SidebarGroup>
      <SidebarGroupContent>
        <SidebarMenu>
          {(configItems ?? []).map((item, i) => {
            const localeItem = localeItems[i];
            if (!localeItem) return null;

            return (
              <SidebarMenuItem key={item.key}>
                <SidebarMenuButton asChild size="sm">
                  <Link href={item.href || '/'} className="flex items-center gap-2 font-semibold">
                    {item.icon && <item.icon />}
                    <span>{localeItem.label}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
