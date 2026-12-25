'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { Spinner } from '@/components/ui/spinner';
import { useIsMobile } from '@/hooks/use-mobile';

interface ActionButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'outline';
  color?: 'primary' | 'danger';
  shape?: 'default' | 'circle';
  icon?: React.ReactNode;
  loading?: boolean;
  responsive?: boolean;
  children?: React.ReactNode;
}

const ActionButton = React.forwardRef<HTMLButtonElement, ActionButtonProps>(
  (
    {
      variant = 'outline',
      color = 'primary',
      shape = 'default',
      icon,
      loading = false,
      responsive = false,
      disabled,
      className,
      children,
      ...props
    },
    ref
  ) => {
    const isMobile = useIsMobile();
    const isFloating = responsive && isMobile;
    const resolvedShape = isFloating ? 'circle' : shape;
    const visibleChildren = isFloating ? null : children;
    const isDisabled = disabled || loading;
    const hasText = !!visibleChildren;
    const hasIcon = !!icon;

    // Base classes
    const baseClasses =
      'inline-flex items-center justify-center font-medium transition-[color,background-color,border-color,opacity,transform,box-shadow] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2';

    // Shape classes
    const shapeClasses = resolvedShape === 'circle' ? 'rounded-full' : 'rounded-md';

    // Size classes based on shape and content
    const sizeClasses =
      resolvedShape === 'circle'
        ? 'h-14 w-14 p-0'
        : hasText && hasIcon
          ? 'h-9 pl-3 pr-4 gap-2'
          : hasText
            ? 'h-9 px-4'
            : 'h-9 w-9 p-0';

    // Variant and color classes
    let variantClasses = '';
    if (variant === 'primary') {
      if (color === 'danger') {
        variantClasses = resolvedShape === 'circle' ? 'btn-fab-danger' : 'btn-danger';
      } else {
        variantClasses = resolvedShape === 'circle' ? 'btn-fab' : 'btn-primary';
      }
    } else {
      // outline variant
      if (color === 'danger') {
        variantClasses =
          'bg-card border border-[var(--color-error)] text-[var(--color-error)] hover:bg-[var(--color-error)]/5 hover:border-[var(--color-error)]/70';
      } else {
        // primary
        variantClasses =
          'bg-card border border-[var(--databi-primary)] text-[var(--databi-primary)] hover:bg-[var(--databi-primary)]/10 hover:border-[var(--databi-primary)]/30';
      }
    }

    // Text size
    const textSizeClasses = 'text-sm font-medium';

    return (
      <button
        ref={ref}
        disabled={isDisabled}
        className={cn(
          baseClasses,
          shapeClasses,
          sizeClasses,
          variantClasses,
          textSizeClasses,
          'whitespace-nowrap',
          isFloating && 'fixed bottom-6 right-6 z-40 shadow-lg',
          className
        )}
        {...props}
      >
        {loading ? (
          <span className="flex shrink-0 items-center justify-center" aria-hidden="true">
            <Spinner className={resolvedShape === 'circle' ? 'h-6 w-6' : 'icon-sm'} />
          </span>
        ) : icon && React.isValidElement(icon) ? (
          <span className="flex shrink-0 items-center justify-center" aria-hidden="true">
            {React.cloneElement(icon as React.ReactElement<React.SVGAttributes<SVGElement>>, {
              className: cn(
                resolvedShape === 'circle' ? 'h-6 w-6 shrink-0' : 'icon-sm shrink-0',
                (icon.props as React.SVGAttributes<SVGElement>).className
              ),
            })}
          </span>
        ) : null}
        {visibleChildren}
      </button>
    );
  }
);

ActionButton.displayName = 'ActionButton';

export { ActionButton };
export type { ActionButtonProps };
