import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

type SeccionTitleGroupProps = {
  title: string;
  description?: string;
  Icon?: LucideIcon;
  ordinal?: number;
  action?: ReactNode;
};

export function SeccionTitleGroup({ title, description, Icon, action }: SeccionTitleGroupProps) {
  return (
    <div className="mb-2 mt-4 text-left">
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-2">
          {Icon && <Icon className="h-6 w-6 shrink-0 text-[var(--databi-primary)]" />}
          <h2 className="text-xl font-bold tracking-tight text-foreground text-left">{title}</h2>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {description && (
        <p className="text-base mt-2 text-muted-foreground text-left">{description}</p>
      )}
    </div>
  );
}

export function SubseccionTitleGroup({
  title,
  description,
  Icon,
  ordinal,
}: SeccionTitleGroupProps) {
  return (
    <div className="text-left">
      <div className="flex gap-2 my-2 items-center">
        {Icon && <Icon className="h-5 w-5 text-[var(--databi-primary)]" />}
        {ordinal && (
          <span className="flex items-center justify-center w-5 h-5 rounded-full bg-[var(--databi-primary)] text-primary-foreground text-xs font-semibold">
            {ordinal}
          </span>
        )}
        <h3 className="text-base font-semibold tracking-tight text-foreground">{title}</h3>
      </div>
      {description && <p className="text-sm mt-2 text-muted-foreground">{description}</p>}
    </div>
  );
}

export function SeccionSubtitleTitleGroup({
  title,
  description,
  Icon,
  ordinal,
}: SeccionTitleGroupProps) {
  return (
    <div className="text-left">
      <div className="flex gap-2 my-2 items-center">
        {Icon && <Icon className="h-5 w-5 text-[var(--databi-primary)]" />}
        {ordinal && (
          <span className="flex items-center justify-center w-6 h-6 rounded-full bg-[var(--databi-primary)] text-primary-foreground text-xs font-semibold">
            {ordinal}
          </span>
        )}
        <h3 className="text-lg font-semibold tracking-tight text-foreground">{title}</h3>
      </div>
      {description && <p className="mt-2 text-base text-muted-foreground">{description}</p>}
    </div>
  );
}
