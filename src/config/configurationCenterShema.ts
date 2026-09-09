import {
  Database,
  Sliders,
  Users,
  ShieldCheck,
  Bell,
  FileText,
  LucideIcon,
  Table2,
} from 'lucide-react';
import { CONFIGURATION_CENTER_BASE_PATH } from './navbarSchema';

export type ConfigurationCenterItem = {
  key: string;
  icon: LucideIcon;
  href: string;
  disabled?: boolean;
};

export const configurationCenterSchema: ConfigurationCenterItem[] = [
  {
    key: 'dataSources',
    icon: Database,
    href: `${CONFIGURATION_CENTER_BASE_PATH}/fuentes-de-datos`,
  },
  {
    key: 'parameters',
    icon: Sliders,
    href: `${CONFIGURATION_CENTER_BASE_PATH}/parametros`,
  },
  {
    key: 'tableConfiguration',
    icon: Table2,
    href: `${CONFIGURATION_CENTER_BASE_PATH}/configuracion-de-tablas`,
  },
  {
    key: 'userManagement',
    icon: Users,
    href: 'manejo-de-usuarios',
    disabled: true,
  },
  {
    key: 'userRoles',
    icon: ShieldCheck,
    href: 'roles-de-usuario',
    disabled: true,
  },
  {
    key: 'notifications',
    icon: Bell,
    href: 'gestionar-notificaciones',
    disabled: true,
  },
  {
    key: 'reportTemplates',
    icon: FileText,
    href: 'plantillas-de-informe',
    disabled: true,
  },
];
