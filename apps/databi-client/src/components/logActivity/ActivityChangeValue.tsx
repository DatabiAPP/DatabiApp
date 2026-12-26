import { useEffect, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import type { LogChange } from '@ikxvxn/databi-sharedtypes';
import DetailField from '@/components/appModals/DetailField';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { TagValueList } from '@/components/logActivity/TagValueList';

interface ActivityChangeValueProps {
  before?: string;
  after?: string;
  beforeItems?: string[];
  afterItems?: string[];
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
  const textRef = useRef<HTMLSpanElement>(null);
  const [isTruncated, setIsTruncated] = useState(false);
  const isMissing = !hasValue || value.trim() === '';

  useEffect(() => {
    const el = textRef.current;
    if (!el || isMissing) {
      setIsTruncated(false);
      return;
    }
    const check = () => setIsTruncated(el.scrollWidth > el.clientWidth + 1);
    check();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isMissing, value]);

  const listItems = value.includes(', ') ? value.split(', ').filter(Boolean) : null;
  const textNode = (
    <span ref={textRef} className="block min-w-0 truncate">
      <span className="sr-only">{label}: </span>{isMissing ? '-' : value}
    </span>
  );

  const wrappedText = isMissing || !showLabelAsTooltip ? textNode : (
    <Tooltip>
      <TooltipTrigger asChild>{textNode}</TooltipTrigger>
      <TooltipContent side="top">{tooltipLabel}</TooltipContent>
    </Tooltip>
  );

  if (isMissing || !isTruncated) return wrappedText;

  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span className="min-w-0 flex-1">{wrappedText}</span>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={label}
            className="inline-flex size-4 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Info className="size-3.5" aria-hidden="true" />
          </button>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-xs whitespace-normal">
          {listItems && listItems.length > 1 ? (
            <ul className="list-disc space-y-0.5 pl-4 text-xs">
              {listItems.map((item, idx) => (
                <li key={`${item}:${idx}`}>{item}</li>
              ))}
            </ul>
          ) : (
            <p className="break-words text-xs">{value}</p>
          )}
        </TooltipContent>
      </Tooltip>
    </span>
  );
}

export function ActivityChangeValue({
  before,
  after,
  beforeItems,
  afterItems,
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

  const renderValue = (
    raw: string | undefined,
    items: string[] | undefined,
    hasValue: boolean,
    label: string,
    tooltipLabel: string
  ) => {
    if (items && items.length > 0 && hasValue) {
      return <TagValueList items={items} />;
    }
    return (
      <TruncatedValue
        value={raw ?? ''}
        hasValue={hasValue}
        label={label}
        tooltipLabel={tooltipLabel}
        showLabelAsTooltip={showLabelsAsTooltips}
      />
    );
  };

  return (
    <div className="grid min-w-0 grid-cols-2 gap-3">
      <DetailField
        label={beforeLabel}
        value={renderValue(before, beforeItems, hasBefore, beforeLabel, beforeTooltip)}
        valueClassName="font-normal"
      />
      <DetailField
        label={afterLabel}
        value={renderValue(after, afterItems, hasAfter, afterLabel, afterTooltip)}
        valueClassName="font-normal"
      />
    </div>
  );
}
