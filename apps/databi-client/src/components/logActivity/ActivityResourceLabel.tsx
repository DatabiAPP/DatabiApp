'use client';

import { ShieldCheck, UserRound, type LucideIcon } from 'lucide-react';
import { OverflowTooltipSpan } from '@/components/ui/overflow-tooltip';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

interface ActivityResourceLabelProps {
  icon: LucideIcon;
  tableIcon: LucideIcon;
  dataSourceIcon: LucideIcon;
  reportIcon: LucideIcon;
  label?: string;
  showResourceIcon?: boolean;
  contextOnly?: boolean;
  table?: string;
  dataSource?: string;
  report?: string;
  actor?: string;
  actorTooltip?: string;
  role?: string;
  roleTooltip?: string;
  tableTooltip: string;
  dataSourceTooltip: string;
  reportTooltip: string;
  showContextValues?: boolean;
  singleLine?: boolean;
}

function ContextIcon({
  icon: Icon,
  label,
  tooltip,
  showValue = false,
  onlyWhenTruncated = false,
}: {
  icon: LucideIcon;
  label: string;
  tooltip: string;
  showValue?: boolean;
  onlyWhenTruncated?: boolean;
}) {
  if (onlyWhenTruncated && showValue) {
    return (
      <span
        role="img"
        aria-label={`${tooltip}: ${label}`}
        className="inline-flex min-w-0 items-center gap-1.5 text-muted-foreground"
      >
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        <OverflowTooltipSpan
          tooltipContent={label}
          className="min-w-0 truncate"
          contentClassName="max-w-xs"
        >
          {label}
        </OverflowTooltipSpan>
      </span>
    );
  }

  const trigger = (
    <span
      role="img"
      aria-label={`${tooltip}: ${label}`}
      className={`inline-flex min-w-0 items-center text-muted-foreground ${showValue ? 'gap-1.5' : 'size-5 shrink-0 justify-center'}`}
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {showValue ? <span className="min-w-0 truncate">{label}</span> : null}
    </span>
  );

  return (
    <Tooltip>
      <TooltipTrigger asChild>{trigger}</TooltipTrigger>
      <TooltipContent side="top">{showValue ? tooltip : `${tooltip}: ${label}`}</TooltipContent>
    </Tooltip>
  );
}

export function ActivityResourceLabel({
  icon: Icon,
  tableIcon: TableIcon,
  dataSourceIcon: DataSourceIcon,
  reportIcon: ReportIcon,
  label,
  showResourceIcon = true,
  contextOnly = false,
  table,
  dataSource,
  report,
  actor,
  actorTooltip,
  role,
  roleTooltip,
  tableTooltip,
  dataSourceTooltip,
  reportTooltip,
  showContextValues = false,
  singleLine = false,
}: ActivityResourceLabelProps) {
  return (
    <span
      className={`flex min-w-0 items-center ${
        showContextValues
          ? singleLine
            ? 'flex-nowrap gap-x-4 overflow-hidden text-xs'
            : 'flex-wrap gap-x-6 gap-y-2 text-sm'
          : 'gap-2'
      }`}
    >
      {!contextOnly ? (
        <>
          {showResourceIcon ? <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" /> : null}
          <span className="min-w-0 truncate">{label}</span>
        </>
      ) : null}
      {showContextValues ? (
        <>
          {actor && actorTooltip ? <ContextIcon icon={UserRound} label={actor} tooltip={actorTooltip} showValue onlyWhenTruncated={singleLine} /> : null}
          {role && roleTooltip ? <ContextIcon icon={ShieldCheck} label={role} tooltip={roleTooltip} showValue onlyWhenTruncated={singleLine} /> : null}
          {dataSource ? <ContextIcon icon={DataSourceIcon} label={dataSource} tooltip={dataSourceTooltip} showValue onlyWhenTruncated={singleLine} /> : null}
          {table ? <ContextIcon icon={TableIcon} label={table} tooltip={tableTooltip} showValue onlyWhenTruncated={singleLine} /> : null}
          {report ? <ContextIcon icon={ReportIcon} label={report} tooltip={reportTooltip} showValue onlyWhenTruncated={singleLine} /> : null}
        </>
      ) : (
        <>
          {report ? <ContextIcon icon={ReportIcon} label={report} tooltip={reportTooltip} /> : null}
          {table ? <ContextIcon icon={TableIcon} label={table} tooltip={tableTooltip} /> : null}
          {dataSource ? <ContextIcon icon={DataSourceIcon} label={dataSource} tooltip={dataSourceTooltip} /> : null}
        </>
      )}
    </span>
  );
}
