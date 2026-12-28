'use client';

import * as LinkModule from 'next/link';

const useLinkStatusSafe: (() => { pending: boolean }) | undefined =
  typeof (LinkModule as { useLinkStatus?: unknown }).useLinkStatus === 'function'
    ? (LinkModule as { useLinkStatus: () => { pending: boolean } }).useLinkStatus
    : undefined;

function ActiveLinkPendingHint() {
  const { pending } = useLinkStatusSafe!();
  if (!pending) return null;
  return (
    <span
      aria-hidden="true"
      className="ml-auto inline-block size-1.5 shrink-0 animate-pulse rounded-full bg-primary motion-reduce:animate-none"
    />
  );
}

export function SidebarLinkPendingHint() {
  if (!useLinkStatusSafe) return null;
  return <ActiveLinkPendingHint />;
}
