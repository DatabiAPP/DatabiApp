import {
  ChartBar,
  NotepadText,
  MessagesSquare,
  Cog,
  History,
  UserPen,
  Bell,
  LogOut,
  Database,
  type LucideIcon,
} from 'lucide-react';
import { use } from 'react';

export const CONFIGURATION_CENTER_BASE_PATH = '/centro-de-ajustes';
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
};

export type User = {
  name: string;
  email: string;
  avatar: string;
};

export const navbarSchema = {
  main: [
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
    },
  ],

  secondaryMenu: [
    { key: 'configuration', href: CONFIGURATION_CENTER_BASE_PATH, icon: Cog },
    { key: 'log', href: '/', icon: History },
    { key: 'suggestions', href: '/', icon: MessagesSquare },
  ],

  userMenu: [
    { key: 'account', href: '/', icon: UserPen },
    { key: 'notifications', href: '/', icon: Bell },
    { key: 'logout', href: '/', icon: LogOut },
  ],
};
