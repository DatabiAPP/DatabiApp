import { Database, Sliders, Users, ShieldCheck, Bell, FileText, LucideIcon } from 'lucide-react';

export type ConfigurationCenterItem = {
  key: string;
  icon: LucideIcon;
  href: string;
};

export const configurationCenterSchema: ConfigurationCenterItem[] = [
  {
    key: 'dataSources',
    icon: Database,
    href: '#',
  },
  {
    key: 'parameters',
    icon: Sliders,
    href: '#',
  },
  {
    key: 'userManagement',
    icon: Users,
    href: '#',
  },
  {
    key: 'userRoles',
    icon: ShieldCheck,
    href: '#',
  },
  {
    key: 'notifications',
    icon: Bell,
    href: '#',
  },
  {
    key: 'reportTemplates',
    icon: FileText,
    href: '#',
  },
];
