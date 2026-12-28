import {
  Building2,
  Database,
  Sliders,
  Users,
  ShieldCheck,
  Bell,
  FileText,
  ScrollText,
  LucideIcon,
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
    key: 'companyManagement',
    icon: Building2,
    href: `${CONFIGURATION_CENTER_BASE_PATH}/gestion-de-empresas`,
  },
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
    key: 'users',
    icon: Users,
    href: `${CONFIGURATION_CENTER_BASE_PATH}/usuarios`,
  },
  {
    key: 'rolesAndPermissions',
    icon: ShieldCheck,
    href: `${CONFIGURATION_CENTER_BASE_PATH}/roles-y-permisos`,
  },
  {
    key: 'logsRetention',
    icon: ScrollText,
    href: `${CONFIGURATION_CENTER_BASE_PATH}/retencion-de-registros-de-actividad`,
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
