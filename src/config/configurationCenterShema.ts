import { Database, Sliders, Users, ShieldCheck, Bell, FileText, LucideIcon } from 'lucide-react';
import { CONFIGURATION_CENTER_BASE_PATH } from './navbarSchema';

export type ConfigurationCenterItem = {
  key: string;
  icon: LucideIcon;
  href: string;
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
    key: 'userManagement',
    icon: Users,
    href: 'manejo-de-usuarios',
  },
  {
    key: 'userRoles',
    icon: ShieldCheck,
    href: 'roles-de-usuario',
  },
  {
    key: 'notifications',
    icon: Bell,
    href: 'gestionar-notificaciones',
  },
  {
    key: 'reportTemplates',
    icon: FileText,
    href: 'plantillas-de-informe',
  },
];
