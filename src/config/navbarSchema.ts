import {
  List,
  NotepadText,
  Cog,
  UserPen,
  LogOut,
  type LucideIcon,
} from 'lucide-react';

export const CONFIGURATION_CENTER_BASE_PATH = '/centro-de-ajustes';
export const REPORTS_PATH = '/reportes';
export const DATA_VIEWER_PATH = '/inicio';
export const ACCOUNT_PATH = '/cuenta';

export type NavbarLocaleItem = {
  key: string;
  label: string;
  submenu?: NavbarLocaleItem[];
};

export type NavbarConfigItem = {
  key: string;
  icon?: LucideIcon;
  href?: string;
  submenu?: NavbarConfigItem[];
  disabled?: boolean;
  separatorBefore?: boolean;
};

export type User = {
  name: string;
  email: string;
  avatar?: string;
};

export const navbarSchema = {
  secondaryMenu: [
    { key: 'dataViewer', href: DATA_VIEWER_PATH, icon: List },
    { key: 'reports', href: REPORTS_PATH, icon: NotepadText },
    { key: 'activityRecords' },
    {
      key: 'configuration',
      href: CONFIGURATION_CENTER_BASE_PATH,
      icon: Cog,
      separatorBefore: true,
    },
  ],

  userMenu: [
    { key: 'account', href: ACCOUNT_PATH, icon: UserPen },
    { key: 'logout', href: '/', icon: LogOut },
  ],
};
