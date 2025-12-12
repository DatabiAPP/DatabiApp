import { Check, X, Pause, RefreshCw, AlertCircle, Box, Workflow } from 'lucide-react';
import { DataSourceStatus } from '@ikxvxn/databi-sharedtypes';

export type StatusConfig = {
  label: string;
  variant: 'default' | 'destructive' | 'secondary' | 'outline';
  bgColor: string;
  iconColor: string;
  icon: typeof Check;
};

export const getStatusConfig = (
  statusLabels: Record<DataSourceStatus, string>
): Record<DataSourceStatus, StatusConfig> => ({
  active: {
    label: statusLabels.active,
    variant: 'default',
    bgColor: 'bg-[var(--color-ok)]',
    iconColor: 'text-white',
    icon: Check,
  },
  syncing: {
    label: statusLabels.syncing,
    variant: 'outline',
    bgColor: 'bg-[var(--color-info)]',
    iconColor: 'text-white',
    icon: RefreshCw,
  },
  error: {
    label: statusLabels.error,
    variant: 'destructive',
    bgColor: 'bg-[var(--color-error)]',
    iconColor: 'text-white',
    icon: X,
  },
  inactive: {
    label: statusLabels.inactive,
    variant: 'secondary',
    bgColor: 'bg-[var(--color-inactive)]',
    iconColor: 'text-white',
    icon: Pause,
  },
  incomplete: {
    label: statusLabels.incomplete,
    variant: 'secondary',
    bgColor: 'bg-[var(--color-warning)]',
    iconColor: 'text-white',
    icon: Workflow,
  },
  unknown: {
    label: statusLabels.unknown,
    variant: 'secondary',
    bgColor: 'bg-[var(--color-unknown)]',
    iconColor: 'text-white',
    icon: Box,
  },
});

export type Pages = {
  configurationCenter: {
    title: string;
    description: string;
    subtitle: string;
  };
};
