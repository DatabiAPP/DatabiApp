import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="skeleton"
      className={cn('bg-accent animate-pulse rounded-md motion-reduce:animate-none', className)}
      {...props}
    />
  );
}

/**
 * Envuelve un estado Skeleton y su contenido concreto con una transición
 * suave `.databi-reveal` al resolver la carga.
 */
function SkeletonTransition({
  loading,
  skeleton,
  children,
  className,
}: {
  loading: boolean;
  skeleton: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  if (loading) {
    return (
      <div key="skeleton" className={cn('databi-reveal', className)}>
        {skeleton}
      </div>
    );
  }
  return (
    <div key="ready" className={cn('databi-reveal', className)}>
      {children}
    </div>
  );
}

export { Skeleton, SkeletonTransition };
