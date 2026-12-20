import {
  Check,
  MonitorX,
  MonitorPlay,
  MonitorPause,
  MonitorDown,
  Monitor,
  MonitorCog,
  Settings2,
  RotateCw,
  CircleCheck,
  CircleX,
  Trash2,
  Type,
  Hash,
  Tags,
  MapPin,
  CalendarDays,
  ToggleLeft,
} from 'lucide-react';
import {
  DataSourceStatus,
  VirtualParameterTypeEnum,
  isNumericParameterType,
  VirtualParameterStatusEnum,
  type VirtualParameterStatus,
} from '@ikxvxn/databi-sharedtypes';

const parameterTypeIcons = new Map([
  [VirtualParameterTypeEnum.text, Type],
  [VirtualParameterTypeEnum.category, Tags],
  [VirtualParameterTypeEnum.geolocation, MapPin],
  [VirtualParameterTypeEnum.numeric_continuous, Hash],
  [VirtualParameterTypeEnum.numeric_discrete, Hash],
]);

export function getParameterTypeIcon(type: string | number) {
  if (type === 'date') return CalendarDays;
  if (type === 'boolean') return ToggleLeft;
  const parameterType = typeof type === 'number'
    ? type
    : VirtualParameterTypeEnum[type as keyof typeof VirtualParameterTypeEnum];
  return parameterTypeIcons.get(
    typeof parameterType === 'number' ? parameterType
      : isNumericParameterType(String(type)) ? VirtualParameterTypeEnum.numeric_continuous
        : VirtualParameterTypeEnum.text
  ) ?? Type;
}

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

export const getParameterStatusConfig = (
  statusLabels: Record<VirtualParameterStatus, string>
): Record<VirtualParameterStatus, StatusConfig> => ({
  configuring: {
    label: statusLabels.configuring,
    variant: 'outline',
    bgColor: 'bg-[var(--color-info)]',
    iconColor: 'text-white',
    icon: Settings2,
  },
  initializing: {
    label: statusLabels.initializing,
    variant: 'outline',
    bgColor: 'bg-[var(--color-warning)]',
    iconColor: 'text-white',
    icon: RotateCw,
  },
  running: {
    label: statusLabels.running,
    variant: 'default',
    bgColor: 'bg-[var(--color-ok)]',
    iconColor: 'text-white',
    icon: CircleCheck,
  },
  error: {
    label: statusLabels.error,
    variant: 'destructive',
    bgColor: 'bg-[var(--color-error)]',
    iconColor: 'text-white',
    icon: CircleX,
  },
  deleting: {
    label: statusLabels.deleting,
    variant: 'secondary',
    bgColor: 'bg-[var(--color-inactive)]',
    iconColor: 'text-white',
    icon: Trash2,
  },
});
