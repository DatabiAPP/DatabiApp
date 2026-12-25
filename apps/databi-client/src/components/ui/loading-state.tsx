import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';

interface Props {
  label: string;
  className?: string;
}

function LoadingState({ label, className }: Props) {
  return (
    <div
      role="status"
      aria-busy="true"
      className={cn('flex items-center justify-center gap-2 text-sm text-muted-foreground', className)}
    >
      <Spinner aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export { LoadingState };
