import { ChevronRight } from 'lucide-react';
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

          return (
            <Collapsible key={item.key} asChild defaultOpen className="group/collapsible">
              <SidebarMenuItem>
                <CollapsibleTrigger asChild>
                  <SidebarMenuButton className="font-semibold" tooltip={localeItem.label}>
                    {item.icon && <item.icon />}
                    <span>{localeItem.label}</span>
                    {item.submenu && item.submenu.length > 0 && (
                      <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                    )}
                  </SidebarMenuButton>
                </CollapsibleTrigger>

                {item.submenu && localeItem.submenu && (
                  <CollapsibleContent>
                    <SidebarMenuSub>
                      {item.submenu.map((subItem, j) => {
                        const subLocale = localeItem.submenu?.[j];
                        if (!subLocale) return null;

                        return (
                          <SidebarMenuSubItem key={subItem.key}>
                            <SidebarMenuSubButton asChild>
                              <a href={subItem.href}>
                                <span>{subLocale.label}</span>
                              </a>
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
