import { Button } from '@/components/ui/button';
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
    <Button
      variant="default"
      size="lg"
      className={`sm:hidden fixed bottom-6 right-6 h-14 w-14 !rounded-full shadow-lg btn-primary p-0 ${className}`}
      aria-label={ariaLabel}
      onClick={onClick}
    >
      <Icon className="h-6 w-6" aria-hidden="true" />
    </Button>
  );
}
