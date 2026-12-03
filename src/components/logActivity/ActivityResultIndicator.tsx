import { AlertTriangle, CircleCheck, CircleX } from 'lucide-react';
import type { LogResult } from '@ikxvxn/databi-sharedtypes';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

const RESULT_PRESENTATION = {
  success: { icon: CircleCheck, color: 'text-[var(--color-ok)]' },
  denied: { icon: AlertTriangle, color: 'text-[var(--color-warning)]' },
  failure: { icon: CircleX, color: 'text-[var(--color-error)]' },
  conflict: { icon: AlertTriangle, color: 'text-[var(--color-warning)]' },
} satisfies Record<LogResult, { icon: typeof CircleCheck; color: string }>;

export function ActivityResultIndicator({
  result,
  label,
  tooltipLabel,
}: {
  result: LogResult;
  label: string;
  tooltipLabel: string;
}) {
  const { icon: Icon, color } = RESULT_PRESENTATION[result];

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span role="img" aria-label={`${tooltipLabel}: ${label}`} className={`inline-flex shrink-0 items-center ${color}`}>
          <Icon className="size-4" aria-hidden="true" />
        </span>
      </TooltipTrigger>
      <TooltipContent side="top">{tooltipLabel}: {label}</TooltipContent>
    </Tooltip>
  );
}
