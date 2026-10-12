'use client';

import { ActionButton, type ActionButtonProps } from '@/components/ui/action-button';
import { forwardRef } from 'react';
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';

interface FloatingActionButtonProps {
  onClick?: () => void;
  icon: LucideIcon;
  ariaLabel: string;
  disabled?: boolean;
}

interface ResponsivePageActionProps extends Omit<ActionButtonProps, 'icon' | 'shape' | 'children'> {
  icon: LucideIcon;
  ariaLabel: string;
  children: ReactNode;
}

export function FloatingActionButton({
  onClick,
  icon: Icon,
  ariaLabel,
  disabled = false,
}: FloatingActionButtonProps) {
  return (
    <ActionButton
      variant="primary"
      shape="circle"
      icon={<Icon className="h-6 w-6" />}
      onClick={onClick}
      disabled={disabled}
      className="fixed bottom-6 right-6 shadow-lg"
      aria-label={ariaLabel}
    />
  );
}

export const ResponsivePageAction = forwardRef<HTMLButtonElement, ResponsivePageActionProps>(
  ({ icon: Icon, ariaLabel, children, className, ...props }, ref) => {
    const isMobile = useIsMobile();

    return (
      <ActionButton
        {...props}
        ref={ref}
        variant="primary"
        shape={isMobile ? 'circle' : 'default'}
        icon={<Icon />}
        aria-label={ariaLabel}
        className={cn(isMobile && 'fixed bottom-6 right-6 z-40 shadow-lg', className)}
      >
        {isMobile ? null : children}
      </ActionButton>
    );
  }
);

ResponsivePageAction.displayName = 'ResponsivePageAction';
