import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { type NavbarLocaleItem, type NavbarConfigItem } from '@/config/navbarSchema';
import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from '@/components/ui/sidebar';

export function AppNavbarContent({
  localeItems,
  configItems,
}: {
  localeItems: NavbarLocaleItem[];
  configItems: NavbarConfigItem[];
}) {
  return (
    <SidebarGroup>
      <SidebarMenu>
        {(configItems ?? []).map((item, i) => {
          const localeItem = localeItems[i];
          if (!localeItem) return null;

          // Item sin submenu - enlace directo
          if (!item.submenu || item.submenu.length === 0) {
            return (
              <SidebarMenuItem key={item.key}>
                <SidebarMenuButton asChild className="font-semibold" tooltip={localeItem.label}>
                  <Link href={item.href || '/'}>
                    {item.icon && <item.icon />}
                    <span>{localeItem.label}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          }

          // Item con submenu - collapsible
          return (
            <Collapsible key={item.key} asChild defaultOpen className="group/collapsible">
              <SidebarMenuItem>
                <CollapsibleTrigger asChild>
                  <SidebarMenuButton className="font-semibold" tooltip={localeItem.label}>
                    {item.icon && <item.icon />}
                    <span>{localeItem.label}</span>
                    <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                  </SidebarMenuButton>
                </CollapsibleTrigger>

                {localeItem.submenu && (
                  <CollapsibleContent>
                    <SidebarMenuSub>
                      {item.submenu.map((subItem, j) => {
                        const subLocale = localeItem.submenu?.[j];
                        if (!subLocale) return null;

                        return (
                          <SidebarMenuSubItem key={subItem.key}>
                            <SidebarMenuSubButton asChild>
                              <Link href={subItem.href || '/'}>
                                <span>{subLocale.label}</span>
                              </Link>
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        );
                      })}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                )}
              </SidebarMenuItem>
            </Collapsible>
          );
        })}
      </SidebarMenu>
    </SidebarGroup>
  );
}
