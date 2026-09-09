import {
  ChartBar,
  NotepadText,
  MessagesSquare,
  Cog,
  MessageSquare,
  UserPen,
  Bell,
  LogOut,
  Database,
  type LucideIcon,
} from 'lucide-react';

export const CONFIGURATION_CENTER_BASE_PATH = '/centro-de-ajustes';
export const REPORTS_PATH = '/reportes';
export const DATA_VIEWER_PATH = '/visor-datos';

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
};

export type User = {
  name: string;
  email: string;
  avatar: string;
};

export const navbarSchema = {
  main: [
    /*
    {
      key: 'dataViewer',
      icon: Database,
      href: DATA_VIEWER_PATH,
    },
    
    {
      key: 'reports',
      icon: NotepadText,
      submenu: [
        { key: 'sales', href: '/' },
        { key: 'purchases', href: '/' },
        { key: 'inventory', href: '/' },
        { key: 'general', href: '/' },
      ],
    },
    
    {
      key: 'graphics',
      icon: ChartBar,
      submenu: [
        { key: 'sales', href: '/' },
        { key: 'purchases', href: '/' },
        { key: 'inventory', href: '/' },
        { key: 'general', href: '/' },
      ],
    },*/
  ],

  secondaryMenu: [
    //{ key: 'graphics', icon: ChartBar, href: '/', disabled: true },
    //{ key: 'notifications', href: '/', icon: MessageSquare, disabled: true },
    { key: 'reports', href: REPORTS_PATH, icon: NotepadText },
    { key: 'configuration', href: CONFIGURATION_CENTER_BASE_PATH, icon: Cog },
  ],

  userMenu: [
    { key: 'account', href: '/', icon: UserPen },
    { key: 'logout', href: '/', icon: LogOut },
  ],
};
