import { type ReactNode, isValidElement, cloneElement, type ReactElement } from 'react';

interface EmptyStateProps {
  text: string;
  icon: ReactNode;
}

export function EmptyState({ text, icon }: EmptyStateProps) {
  const hasOwnClasses =
    isValidElement(icon) &&
    typeof icon.props === 'object' &&
    icon.props !== null &&
    'className' in icon.props &&
    Boolean(icon.props.className);

  return (
    <div className="flex flex-col items-center justify-center min-h-full gap-2">
      {isValidElement(icon) && !hasOwnClasses ? (
        cloneElement(icon as ReactElement<{ className?: string; 'aria-hidden'?: boolean }>, {
          className: 'w-8 h-8 text-muted-foreground mb-2 icon-impact-animate',
          'aria-hidden': true,
        })
      ) : (
        <div className="mb-2" aria-hidden="true">
          {icon}
        </div>
      )}
      <p className="text-sm text-muted-foreground text-center">{text}</p>
    </div>
  );
}
