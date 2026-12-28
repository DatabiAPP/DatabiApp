'use client';

import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { SidebarLinkPendingHint } from '@/components/sideBar/SidebarLinkPendingHint';
import {
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar';
import type { CompanyPermissionsStatus } from '@/hooks/useCompanyPermissions';

interface AppPermissionNavItemProps {
  status: CompanyPermissionsStatus;
  canAccess: boolean;
  href: string;
  label: string;
  Icon: LucideIcon;
}

export function AppPermissionNavSkeleton() {
  return (
    <SidebarMenuItem aria-hidden="true">
      <SidebarMenuButton size="sm" disabled>
        <Skeleton className="size-4 shrink-0 rounded-sm motion-reduce:animate-none" />
        <span>
          <Skeleton className="h-3 w-28 rounded-sm motion-reduce:animate-none" />
        </span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

export function AppPermissionNavItem({
  status,
  canAccess,
  href,
  label,
  Icon,
}: AppPermissionNavItemProps) {
  if (status === 'loading') {
    return <AppPermissionNavSkeleton />;
  }

  if (status !== 'ready' || !canAccess) return null;

  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild size="sm">
        <Link href={href} className="navbar-item">
          <Icon aria-hidden="true" />
          <span>{label}</span>
          <SidebarLinkPendingHint />
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}
