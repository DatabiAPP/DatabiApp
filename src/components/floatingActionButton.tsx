import { ActionButton } from '@/components/ui/action-button';
import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

interface FloatingActionButtonProps {
  onClick?: () => void;
  icon: LucideIcon;
  ariaLabel: string;
  className?: string;
  disabled?: boolean;
}

interface ResponsivePageActionProps extends Omit<FloatingActionButtonProps, 'className'> {
  children: ReactNode;
}

export function FloatingActionButton({
  onClick,
  icon: Icon,
  ariaLabel,
  className = '',
  disabled = false,
}: FloatingActionButtonProps) {
  return (
    <ActionButton
      variant="primary"
      shape="circle"
      icon={<Icon className="h-6 w-6" />}
      onClick={onClick}
      disabled={disabled}
      className={cn('fixed bottom-6 right-6 shadow-lg', className)}
      aria-label={ariaLabel}
    />
  );
}

export function ResponsivePageAction({
  onClick,
  icon: Icon,
  ariaLabel,
  disabled = false,
  children,
}: ResponsivePageActionProps) {
  return (
    <>
      <div className="hidden md:block">
        <ActionButton
          variant="primary"
          icon={<Icon />}
          onClick={onClick}
          disabled={disabled}
          aria-label={ariaLabel}
        >
          {children}
        </ActionButton>
      </div>
      <div className="md:hidden">
        <FloatingActionButton
          onClick={onClick}
          icon={Icon}
          ariaLabel={ariaLabel}
          disabled={disabled}
        />
      </div>
    </>
  );
}
