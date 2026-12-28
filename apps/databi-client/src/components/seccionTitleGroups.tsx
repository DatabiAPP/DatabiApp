import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

type SeccionTitleGroupProps = {
  title: string;
  description?: ReactNode;
  descriptionAction?: ReactNode;
  Icon?: LucideIcon;
  iconTooltip?: string;
  ordinal?: number;
  action?: ReactNode;
  iconColor?: 'primary' | 'foreground';
  balancedSpacing?: boolean;
};

type TitleGroupProps = SeccionTitleGroupProps & {
  headingLevel: 'h2' | 'h3';
  titleClassName: string;
  iconClassName: string;
  ordinalClassName: string;
  descriptionClassName: string;
  bottomMarginClassName?: string;
  slot?: string;
};

function TitleGroup({
  title,
  description,
  descriptionAction,
  Icon,
  iconTooltip,
  ordinal,
  action,
  balancedSpacing = false,
  headingLevel,
  titleClassName,
  iconClassName,
  ordinalClassName,
  descriptionClassName,
  bottomMarginClassName = 'mb-0',
  slot,
}: TitleGroupProps) {
  const Heading = headingLevel;

  return (
    <div
      data-slot={slot}
      className={`${balancedSpacing ? `mt-0 ${bottomMarginClassName} gap-1.5` : 'mt-2 mb-2 gap-2'} flex flex-col text-left`}
    >
      <div className={`flex shrink-0 justify-between gap-4 ${balancedSpacing ? 'h-auto items-center' : 'h-9 items-start'}`}>
        <div className="flex min-w-0 items-center gap-2">
          {Icon && (iconTooltip ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span role="img" aria-label={iconTooltip} tabIndex={0} className="inline-flex shrink-0 items-center justify-center">
                  <Icon className={iconClassName} aria-hidden="true" />
                </span>
              </TooltipTrigger>
              <TooltipContent side="top">{iconTooltip}</TooltipContent>
            </Tooltip>
          ) : <Icon className={iconClassName} aria-hidden="true" />)}
          {ordinal !== undefined && <span className={ordinalClassName}>{ordinal}</span>}
          <Heading className={titleClassName}>{title}</Heading>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {(description || descriptionAction) && (
        descriptionAction ? (
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
            {description ? <div className={descriptionClassName}>{description}</div> : <span />}
            <div className="shrink-0">{descriptionAction}</div>
          </div>
        ) : (
          <p className={descriptionClassName}>{description}</p>
        )
      )}
    </div>
  );
}

export function SeccionTitleGroup(props: SeccionTitleGroupProps) {
  return (
    <TitleGroup
      {...props}
      headingLevel="h2"
      titleClassName="text-left text-xl font-bold tracking-tight text-foreground"
      iconClassName="h-6 w-6 shrink-0 text-[var(--databi-primary)]"
      ordinalClassName="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--databi-primary)] text-xs font-semibold text-primary-foreground"
      descriptionClassName="text-left text-base text-muted-foreground"
    />
  );
}

export function SubseccionTitleGroup(props: SeccionTitleGroupProps) {
  const iconColorClass = props.iconColor === 'foreground' ? 'text-foreground' : 'text-[var(--databi-primary)]';

  return (
    <TitleGroup
      {...props}
      balancedSpacing={props.balancedSpacing ?? true}
      bottomMarginClassName="mb-5"
      slot="subsection-title"
      headingLevel="h3"
      titleClassName="text-base font-semibold tracking-tight text-foreground"
      iconClassName={`h-5 w-5 ${iconColorClass}`}
      ordinalClassName="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--databi-primary)] text-xs font-semibold text-primary-foreground"
      descriptionClassName="text-sm text-muted-foreground"
    />
  );
}

export function SeccionSubtitleTitleGroup(props: SeccionTitleGroupProps) {
  return (
    <TitleGroup
      {...props}
      balancedSpacing={props.balancedSpacing ?? true}
      bottomMarginClassName="mb-5"
      slot="subsection-title"
      headingLevel="h3"
      titleClassName="text-lg font-semibold tracking-tight text-foreground"
      iconClassName="h-5 w-5 text-[var(--databi-primary)]"
      ordinalClassName="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--databi-primary)] text-xs font-semibold text-primary-foreground"
      descriptionClassName="text-base text-muted-foreground"
    />
  );
}
