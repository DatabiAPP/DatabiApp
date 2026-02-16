import { ActionButton } from '@/components/ui/action-button';
import { LucideIcon } from 'lucide-react';

interface FloatingActionButtonProps {
  onClick: () => void;
  icon: LucideIcon;
  ariaLabel: string;
  className?: string;
}

export function FloatingActionButton({
  onClick,
  icon: Icon,
  ariaLabel,
  className = '',
}: FloatingActionButtonProps) {
  return (
    <ActionButton
      variant="primary"
      shape="circle"
      icon={<Icon className="h-6 w-6" />}
      onClick={onClick}
      className={`sm:hidden fixed bottom-6 right-6 shadow-lg ${className}`}
      aria-label={ariaLabel}
    />
  );
}
