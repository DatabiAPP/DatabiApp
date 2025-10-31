import { ChevronRight, type LucideIcon } from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from '@/components/ui/sidebar';

type NavbarLocaleItem = {
  key: string;
  label: string;
  submenu?: NavbarLocaleItem[];
};

type NavbarConfigItem = {
  key: string;
  icon?: LucideIcon;
  href?: string;
  submenu?: NavbarConfigItem[];
};

export function AppNavbarContent({
  navbarLocaleItems,
  navbarConfigItems,
}: {
  navbarLocaleItems: NavbarLocaleItem[];
  navbarConfigItems: NavbarConfigItem[];
}) {
  return (
    <SidebarGroup>
      <SidebarMenu>
        {navbarConfigItems.map((item, i) => {
          const localeItem = navbarLocaleItems[i];
          if (!localeItem) return null;

          return (
            <Collapsible key={item.key} asChild defaultOpen className="group/collapsible">
              <SidebarMenuItem>
                <CollapsibleTrigger asChild>
                  <SidebarMenuButton tooltip={localeItem.label}>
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
