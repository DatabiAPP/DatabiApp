import type { ReactNode } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { ENTITY_CARD_CLASS_NAME } from '@/components/entityCardStyles';
import { EntityStatusBar } from '@/components/entityStatusBar';
import type { StatusConfig } from '@/config/pagesSchema';
import { cn } from '@/lib/utils';

export interface EntityListCardProps {
  statusConfig: StatusConfig;
  statusIcon?: StatusConfig['icon'];
  statusAriaLabel?: string;
  ariaLabel?: string;
  loading?: boolean;
  onClick?: () => void;
  interactive?: boolean;
  className?: string;
  rightContent?: ReactNode;
  footerContent?: ReactNode;
  children: ReactNode;
}

export function EntityListCard({
  statusConfig,
  statusIcon,
  statusAriaLabel,
  ariaLabel,
  loading = false,
  onClick,
  interactive = false,
  className,
  rightContent,
  footerContent,
  children,
}: EntityListCardProps) {
  return (
    <Card
      className={cn(
        ENTITY_CARD_CLASS_NAME,
        'no-active-scale gap-0 overflow-hidden p-0 py-0',
        !interactive && !onClick && 'cursor-default',
        className
      )}
      role={interactive ? 'button' : 'article'}
      tabIndex={interactive ? 0 : undefined}
      aria-label={ariaLabel}
      onClick={loading ? undefined : onClick}
      onKeyDown={
        interactive
          ? (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
    >
      <CardContent className="m-0 flex flex-1 items-stretch p-0">
        <EntityStatusBar
          statusConfig={statusConfig}
          icon={statusIcon}
          ariaLabel={loading ? undefined : statusAriaLabel}
          loading={loading}
        />
        <div className="flex min-w-0 flex-1 flex-col justify-center px-4 py-3">
          <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
            <div className="min-w-0 flex-grow sm:mr-1">{children}</div>
            {rightContent ? (
              <div className="flex w-full shrink-0 items-center justify-end gap-1.5 sm:ml-auto sm:w-auto">
                {rightContent}
              </div>
            ) : null}
          </div>
          {footerContent}
        </div>
      </CardContent>
    </Card>
  );
}
