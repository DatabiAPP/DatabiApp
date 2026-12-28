'use client';

import { Building2, CheckCircle2, Clock, UserCheck } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

interface UserDetailsIconsProps {
  emailVerified: boolean;
  verifiedLabel: string;
  pendingLabel: string;
  linkedCompaniesTooltip?: string | null;
  isCurrentUser: boolean;
  currentUserLabel: string;
}

/** Shared user status icons column (email verification, linked companies count, current user). */
export function UserDetailsIcons({
  emailVerified,
  verifiedLabel,
  pendingLabel,
  linkedCompaniesTooltip,
  isCurrentUser,
  currentUserLabel,
}: UserDetailsIconsProps) {
  const statusLabel = emailVerified ? verifiedLabel : pendingLabel;

  return (
    <div className="flex min-w-0 items-center gap-2.5" onClick={event => event.stopPropagation()}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={statusLabel}
            className="inline-flex size-5 items-center justify-center rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {emailVerified ? (
              <CheckCircle2 className="size-4 text-[var(--color-ok)]" aria-hidden="true" />
            ) : (
              <Clock className="size-4 text-[var(--color-warning)]" aria-hidden="true" />
            )}
          </button>
        </TooltipTrigger>
        <TooltipContent side="top">{statusLabel}</TooltipContent>
      </Tooltip>

      {linkedCompaniesTooltip ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={linkedCompaniesTooltip}
              className="inline-flex size-5 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Building2 className="size-4" aria-hidden="true" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="top" className="max-w-xs whitespace-normal">
            {linkedCompaniesTooltip}
          </TooltipContent>
        </Tooltip>
      ) : null}

      {isCurrentUser ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={currentUserLabel}
              className="inline-flex size-5 items-center justify-center rounded-sm text-[var(--databi-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <UserCheck className="size-4" aria-hidden="true" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="top">{currentUserLabel}</TooltipContent>
        </Tooltip>
      ) : null}
    </div>
  );
}
