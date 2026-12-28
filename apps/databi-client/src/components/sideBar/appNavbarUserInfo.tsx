'use client';

import { CircleUserRound, EllipsisVertical } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { type NavbarLocaleItem, type User } from '@/config/navbarSchema';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { navbarSchema } from '@/config/navbarSchema';
import { logout } from '@/api/authService';
import { clearStoredCurrentCompanyId } from '@/lib/utils';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { clearSession, selectCurrentUser } from '@/store/authSlice';

const UserAvatar = ({ user }: { user: User }) => (
  <Avatar className="h-8 w-8 rounded-lg">
    {user.avatar && <AvatarImage src={user.avatar} alt={user.name} />}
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
  const router = useRouter();
  const dispatch = useAppDispatch();
  const configItems = navbarSchema.userMenu;
  const sessionUser = useAppSelector(selectCurrentUser);
  const displayUser = sessionUser
    ? {
        name: sessionUser.name,
        email: sessionUser.email,
        avatar: sessionUser.avatarUrl,
      }
    : user;

  async function handleItemClick(key: string, href?: string) {
    if (key === 'logout') {
      try {
        await logout();
      } catch {
        /* ignorar */
      }
      dispatch(clearSession());
      clearStoredCurrentCompanyId();
      router.push('/login');
    } else if (href) {
      router.push(href);
    }
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <UserAvatar user={displayUser} />
              <UserInfo user={displayUser} />
              <EllipsisVertical className="ml-auto size-4" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>

          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
            side={isMobile ? 'bottom' : 'right'}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuGroup>
              {(configItems ?? []).map((item, i) => {
                const localeItem =
                  localeItems.find((entry) => entry.key === item.key) ?? localeItems[i];
                if (!localeItem) return null;

                return (
                  <DropdownMenuItem key={item.key} onClick={() => handleItemClick(item.key, item.href)}>
                    {item.icon && <item.icon />} {localeItem.label}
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
