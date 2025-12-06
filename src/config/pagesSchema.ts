import { Check, X, Pause, RefreshCw } from 'lucide-react';

export type DataSourceStatus = 'active' | 'error' | 'inactive' | 'syncing';

export type DataSource = {
  id: string;
  name: string;
  typeOfOrigin: string;
  endpointUrl: string;
  status?: DataSourceStatus;
  tables: Array<{
    name: string;
    params: Array<{
      name: string;
      alias?: string;
      type: string;
      isKey: boolean;
    }>;
    initiallySynced: boolean;
    progressiveSyncField: string;
    lastSync: string;
  }>;
  createdAt: string;
};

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
});

export type Pages = {
  configurationCenter: {
    title: string;
    description: string;
    subtitle: string;
  };
};
