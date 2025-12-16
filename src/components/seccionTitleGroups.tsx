import type { LucideIcon } from 'lucide-react';

type SeccionTitleGroupProps = {
  title: string;
  description?: string;
  Icon?: LucideIcon;
  ordinal?: number;
};

export function SeccionTitleGroup({ title, description }: SeccionTitleGroupProps) {
  return (
    <div className="mb-2 mt-4 text-left">
      <h2 className="text-xl font-bold tracking-tight text-zinc-900 text-left">{title}</h2>
      {description && <p className="text-base mt-2 text-zinc-600 text-left">{description}</p>}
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
        <h3 className="text-base font-semibold tracking-tight text-zinc-900">{title}</h3>
      </div>
      {description && <p className="text-sm mt-2 text-zinc-600">{description}</p>}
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
        <h3 className="text-lg font-semibold tracking-tight text-zinc-900">{title}</h3>
      </div>
      {description && <p className="mt-2 text-base text-zinc-600">{description}</p>}
    </div>
  );
}
