import type { LogChange } from '@ikxvxn/databi-sharedtypes';
import DetailField from '@/components/appModals/DetailField';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

interface ActivityChangeValueProps {
  before?: string;
  after?: string;
  hasBefore: boolean;
  hasAfter: boolean;
  outcome?: LogChange['outcome'];
  beforeLabel: string;
  afterLabel: string;
  beforeTooltip: string;
  afterTooltip: string;
  showLabelsAsTooltips?: boolean;
  resultLabel: string;
  notAppliedLabel: string;
  compact?: boolean;
}

function TruncatedValue({
  value,
  hasValue,
  label,
  tooltipLabel,
  showLabelAsTooltip,
}: {
  value: string;
  hasValue: boolean;
  label: string;
  tooltipLabel: string;
  showLabelAsTooltip: boolean;
}) {
  const isMissing = !hasValue || value.trim() === '';
  const content = (
    <span className="block min-w-0 truncate" title={!isMissing && !showLabelAsTooltip ? value : undefined}>
      <span className="sr-only">{label}: </span>{isMissing ? '-' : value}
    </span>
  );

  if (isMissing || !showLabelAsTooltip) return content;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {content}
      </TooltipTrigger>
      <TooltipContent side="top">{tooltipLabel}</TooltipContent>
    </Tooltip>
  );
}

export function ActivityChangeValue({
  before,
  after,
  hasBefore,
  hasAfter,
  outcome,
  beforeLabel,
  afterLabel,
  beforeTooltip,
  afterTooltip,
  showLabelsAsTooltips = true,
  resultLabel,
  notAppliedLabel,
  compact = false,
}: ActivityChangeValueProps) {
  if (outcome === 'rejected') {
    return compact ? (
      <span role="status" aria-label={`${resultLabel}: ${notAppliedLabel}`} className="block min-w-0 truncate text-muted-foreground" title={notAppliedLabel}>
        {notAppliedLabel}
      </span>
    ) : (
      <div className="col-span-2">
        <DetailField
          label={resultLabel}
          value={<span role="status" title={notAppliedLabel}>{notAppliedLabel}</span>}
        />
      </div>
    );
  }

  if (compact) {
    return (
      <div className="grid min-w-0 grid-cols-2 gap-2">
        <TruncatedValue value={before ?? ''} hasValue={hasBefore} label={beforeLabel} tooltipLabel={beforeTooltip} showLabelAsTooltip={showLabelsAsTooltips} />
        <TruncatedValue value={after ?? ''} hasValue={hasAfter} label={afterLabel} tooltipLabel={afterTooltip} showLabelAsTooltip={showLabelsAsTooltips} />
      </div>
    );
  }

  return (
    <div className="grid min-w-0 grid-cols-2 gap-3">
      <DetailField
        label={beforeLabel}
        value={<TruncatedValue value={before ?? ''} hasValue={hasBefore} label={beforeLabel} tooltipLabel={beforeTooltip} showLabelAsTooltip={showLabelsAsTooltips} />}
        valueClassName="font-normal"
      />
      <DetailField
        label={afterLabel}
        value={<TruncatedValue value={after ?? ''} hasValue={hasAfter} label={afterLabel} tooltipLabel={afterTooltip} showLabelAsTooltip={showLabelsAsTooltips} />}
        valueClassName="font-normal"
      />
    </div>
  );
}
