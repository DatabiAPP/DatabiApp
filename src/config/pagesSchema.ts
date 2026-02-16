import {
  Check,
  MonitorX,
  MonitorPlay,
  MonitorPause,
  MonitorDown,
  Monitor,
  MonitorCog,
} from 'lucide-react';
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
    icon: MonitorPlay,
  },
  syncing: {
    label: statusLabels.syncing,
    variant: 'outline',
    bgColor: 'bg-[var(--color-info)]',
    iconColor: 'text-white',
    icon: MonitorDown,
  },
  error: {
    label: statusLabels.error,
    variant: 'destructive',
    bgColor: 'bg-[var(--color-error)]',
    iconColor: 'text-white',
    icon: MonitorX,
  },
  inactive: {
    label: statusLabels.inactive,
    variant: 'secondary',
    bgColor: 'bg-[var(--color-inactive)]',
    iconColor: 'text-white',
    icon: MonitorPause,
  },
  incomplete: {
    label: statusLabels.incomplete,
    variant: 'secondary',
    bgColor: 'bg-[var(--color-warning)]',
    iconColor: 'text-white',
    icon: MonitorCog,
  },
  unknown: {
    label: statusLabels.unknown,
    variant: 'secondary',
    bgColor: 'bg-[var(--color-unknown)]',
    iconColor: 'text-white',
    icon: Monitor,
  },
});

export type Pages = {
  configurationCenter: {
    title: string;
    description: string;
    subtitle: string;
  };
};
