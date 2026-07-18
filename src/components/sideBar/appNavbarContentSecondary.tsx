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

function NavbarItemContent({
  item,
  localeItem,
}: {
  item: NavbarConfigItem;
  localeItem: NavbarLocaleItem;
}) {
  return (
    <>
      {item.icon && <item.icon />}
      <span>{localeItem.label}</span>
    </>
  );
}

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
                  {item.disabled ? (
                    <span className="navbar-item navbar-item--disabled">
                      <NavbarItemContent item={item} localeItem={localeItem} />
                    </span>
                  ) : (
                    <Link href={item.href || '/'} className="navbar-item">
                      <NavbarItemContent item={item} localeItem={localeItem} />
                    </Link>
                  )}
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
