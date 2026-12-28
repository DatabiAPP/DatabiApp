import * as React from 'react';
import Link from 'next/link';
import { type NavbarLocaleItem, type NavbarConfigItem } from '@/config/navbarSchema';
import { AppPermissionNavSkeleton } from '@/components/sideBar/AppPermissionNavItem';
import { SidebarLinkPendingHint } from '@/components/sideBar/SidebarLinkPendingHint';
import { Separator } from '@/components/ui/separator';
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
  loading = false,
}: {
  localeItems: NavbarLocaleItem[];
  configItems: NavbarConfigItem[];
  customMenuItems?: Partial<Record<string, React.ReactNode>>;
  loading?: boolean;
} & React.ComponentPropsWithoutRef<typeof SidebarGroup>) {
  return (
    <SidebarGroup>
      <SidebarGroupContent>
        <SidebarMenu>
          {(configItems ?? []).map((item) => {
            const customMenuItem = customMenuItems?.[item.key];
            const localeItem = localeItems.find(({ key }) => key === item.key);
            if (!loading && !customMenuItem && !localeItem) return null;

            return (
              <React.Fragment key={item.key}>
                {item.separatorBefore ? (
                  <SidebarMenuItem aria-hidden="true">
                    <Separator className="my-2" />
                  </SidebarMenuItem>
                ) : null}
                {loading ? <AppPermissionNavSkeleton /> : customMenuItem ?? (
                  localeItem ? (
                    <SidebarMenuItem>
                      <SidebarMenuButton asChild size="sm">
                        {item.disabled ? (
                          <span className="navbar-item navbar-item--disabled">
                            <NavbarItemContent item={item} localeItem={localeItem} />
                          </span>
                        ) : (
                          <Link href={item.href || '/'} className="navbar-item">
                            <NavbarItemContent item={item} localeItem={localeItem} />
                            <SidebarLinkPendingHint />
                          </Link>
                        )}
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ) : null
                )}
              </React.Fragment>
            );
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
