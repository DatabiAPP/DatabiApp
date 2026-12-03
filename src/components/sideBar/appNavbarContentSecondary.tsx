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
  customMenuItems,
}: {
  localeItems: NavbarLocaleItem[];
  configItems: NavbarConfigItem[];
  customMenuItems?: Partial<Record<string, React.ReactNode>>;
} & React.ComponentPropsWithoutRef<typeof SidebarGroup>) {
  return (
    <SidebarGroup>
      <SidebarGroupContent>
        <SidebarMenu>
          {(configItems ?? []).map((item) => {
            const customMenuItem = customMenuItems?.[item.key];
            if (customMenuItem) {
              return <React.Fragment key={item.key}>{customMenuItem}</React.Fragment>;
            }

            const localeItem = localeItems.find(({ key }) => key === item.key);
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
