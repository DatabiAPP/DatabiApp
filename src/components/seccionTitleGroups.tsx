import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

type SeccionTitleGroupProps = {
  title: string;
  description?: string;
  Icon?: LucideIcon;
  ordinal?: number;
  action?: ReactNode;
};

type TitleGroupProps = SeccionTitleGroupProps & {
  headingLevel: 'h2' | 'h3';
  titleClassName: string;
  iconClassName: string;
  ordinalClassName: string;
  descriptionClassName: string;
};

function TitleGroup({
  title,
  description,
  Icon,
  ordinal,
  action,
  headingLevel,
  titleClassName,
  iconClassName,
  ordinalClassName,
  descriptionClassName,
}: TitleGroupProps) {
  const Heading = headingLevel;

  return (
    <div className="mt-2 mb-2 flex flex-col gap-2 text-left">
      <div className="flex h-9 shrink-0 items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-2">
          {Icon && <Icon className={iconClassName} />}
          {ordinal !== undefined && <span className={ordinalClassName}>{ordinal}</span>}
          <Heading className={titleClassName}>{title}</Heading>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {description && <p className={descriptionClassName}>{description}</p>}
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
  return (
    <TitleGroup
      {...props}
      headingLevel="h3"
      titleClassName="text-base font-semibold tracking-tight text-foreground"
      iconClassName="h-5 w-5 text-[var(--databi-primary)]"
      ordinalClassName="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--databi-primary)] text-xs font-semibold text-primary-foreground"
      descriptionClassName="text-sm text-muted-foreground"
    />
  );
}

export function SeccionSubtitleTitleGroup(props: SeccionTitleGroupProps) {
  return (
    <TitleGroup
      {...props}
      headingLevel="h3"
      titleClassName="text-lg font-semibold tracking-tight text-foreground"
      iconClassName="h-5 w-5 text-[var(--databi-primary)]"
      ordinalClassName="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--databi-primary)] text-xs font-semibold text-primary-foreground"
      descriptionClassName="text-base text-muted-foreground"
    />
  );
}
