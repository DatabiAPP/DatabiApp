import type { ReactNode } from 'react';
import { EntityListCard } from '@/components/entityListCard';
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

export function ParameterCardShell(props: ParameterCardShellProps) {
  return <EntityListCard {...props} />;
}
