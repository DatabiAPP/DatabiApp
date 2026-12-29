import { CircleHelp, UserRound } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { CustomerFamilyFields } from '@ikxvxn/databi-sharedtypes';

export function renderCustomerHierarchyCell(
  value: unknown,
  row: CustomerFamilyFields & { customerHierarchyDepth?: number | null },
) {
  if (typeof value !== 'string' || !value.trim()) return null;

  const depth = row.customerHierarchyDepth ?? (row.customerFamilyPath?.length ?? 0) - 1;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={value}
          className="inline-flex h-5 min-w-5 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onClick={(event) => event.stopPropagation()}
        >
          {depth === 0 ? (
            <UserRound className="size-4 shrink-0" aria-hidden="true" />
          ) : depth > 0 ? (
            <span
              className="inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full border border-current px-0.5 text-[10px] leading-none tabular-nums"
              aria-hidden="true"
            >
              {depth}
            </span>
          ) : (
            <CircleHelp className="size-4 shrink-0" aria-hidden="true" />
          )}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top">{value}</TooltipContent>
    </Tooltip>
  );
}
