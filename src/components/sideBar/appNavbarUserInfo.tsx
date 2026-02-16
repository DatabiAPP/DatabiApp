'use client';

import { CircleUserRound, EllipsisVertical } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { type NavbarLocaleItem, type NavbarConfigItem, type User } from '@/config/navbarSchema';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { navbarSchema } from '@/config/navbarSchema';

const UserAvatar = ({ user }: { user: User }) => (
  <Avatar className="h-8 w-8 rounded-lg">
    <AvatarImage src={user.avatar} alt={user.name} />
    <AvatarFallback className="rounded-lg">
      <CircleUserRound />
    </AvatarFallback>
  </Avatar>
);

const UserInfo = ({ user }: { user: User }) => (
  <div className="grid flex-1 text-left text-sm leading-tight">
    <span className="truncate font-medium">{user.name}</span>
    <span className="truncate text-xs">{user.email}</span>
  </div>
);

export function AppNavbarUserInfo({
  user,
  localeItems,
}: {
  user: User;
  localeItems: NavbarLocaleItem[];
}) {
  const { isMobile } = useSidebar();
  const configItems = navbarSchema.userMenu;

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <UserAvatar user={user} />
              <UserInfo user={user} />
              <EllipsisVertical className="ml-auto size-4" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>

          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
            side={isMobile ? 'bottom' : 'right'}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuLabel className="p-0 font-normal">
              <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                <UserAvatar user={user} />
                <UserInfo user={user} />
              </div>
            </DropdownMenuLabel>

            <DropdownMenuSeparator />

            <DropdownMenuGroup>
              {(configItems ?? []).map((item, i) => {
                const localeItem = localeItems[i];
                if (!localeItem) return null;

                return (
                  <DropdownMenuItem key={item.key} asChild>
                    <div>
                      {item.icon && <item.icon />} {localeItem.label}
                    </div>
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
