import type { ReactNode } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { ENTITY_CARD_CLASS_NAME } from '@/components/entityCardStyles';
import { EntityStatusBar } from '@/components/entityStatusBar';
import type { StatusConfig } from '@/config/pagesSchema';

interface ParameterCardShellProps {
  statusConfig: StatusConfig;
  statusIcon?: StatusConfig['icon'];
  statusAriaLabel?: string;
  ariaLabel?: string;
  loading?: boolean;
  onClick?: () => void;
  interactive?: boolean;
  children: ReactNode;
}

export function ParameterCardShell({
  statusConfig,
  statusIcon,
  statusAriaLabel,
  ariaLabel,
  loading = false,
  onClick,
  interactive = false,
  children,
}: ParameterCardShellProps) {
  return (
    <Card
      className={`${ENTITY_CARD_CLASS_NAME} no-active-scale`}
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
      <CardContent className="p-0 m-0">
        <div className="flex items-stretch flex-1">
          <EntityStatusBar
            statusConfig={statusConfig}
            icon={statusIcon}
            ariaLabel={loading ? undefined : statusAriaLabel}
            loading={loading}
          />
          <div className="flex flex-row items-center sm:flex-wrap flex-1 min-w-0">
            <div className="flex-grow min-w-0 mr-4">{children}</div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
