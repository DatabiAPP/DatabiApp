import { ReactNode } from 'react';

interface EmptyStateProps {
  text: string;
  icon: ReactNode;
}

export function EmptyState({ text, icon }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center min-h-full gap-2">
      {icon && typeof icon === 'object' && 'type' in icon ? (
        // @ts-ignore
        <icon.type
          className="w-8 h-8 text-muted-foreground mb-2 icon-impact-animate"
          aria-hidden="true"
        />
      ) : (
        icon
      )}
      <p className="text-sm text-muted-foreground text-center">{text}</p>
    </div>
  );
}
