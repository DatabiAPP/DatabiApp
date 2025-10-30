import { ChartBar, NotepadText, MessagesSquare, Cog, History } from 'lucide-react';

export const navbarSchema = {
  main: [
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
    { key: 'configuration', href: '/', icon: Cog },
    { key: 'log', href: '/', icon: History },
    { key: 'suggestions', href: '/', icon: MessagesSquare },
  ],
};
