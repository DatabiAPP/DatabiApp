import {
  UserPen,
  Bell,
  LogOut,
  AudioWaveform,
  ChartBar,
  NotepadText,
  Command,
  MessagesSquare,
  GalleryVerticalEnd,
  Cog,
  History,
} from 'lucide-react';

export const SIDEBAR_DATA = {
  user: {
    name: 'Kevin Arias',
    email: 'karias@email.com',
    avatar: '/avatars/shadcn.jpg',
  },
  teams: [
    { name: 'Acme Inc', logo: GalleryVerticalEnd, plan: 'Enterprise' },
    { name: 'Acme Corp.', logo: AudioWaveform, plan: 'Startup' },
    { name: 'Evil Corp.', logo: Command, plan: 'Free' },
  ],
  sideMain: [
    {
      title: 'Reportes',
      url: '#',
      icon: NotepadText,
      isActive: true,
      items: [
        { title: 'Ventas', url: '#' },
        { title: 'Compras', url: '#' },
        { title: 'Inventarios', url: '#' },
        { title: 'General', url: '#' },
      ],
    },
    {
      title: 'Análisis Gráfico',
      url: '#',
      icon: ChartBar,
      isActive: true,
      items: [
        { title: 'Ventas', url: '#' },
        { title: 'Compras', url: '#' },
        { title: 'Inventarios', url: '#' },
        { title: 'General', url: '#' },
      ],
    },
  ],
  sideSecondary: [
    { title: 'Configuraciones', url: '#', icon: Cog },
    { title: 'Registro', url: '#', icon: History },
    { title: 'Sugerencias', url: '#', icon: MessagesSquare },
  ],
};

export const SIDEBAR_USER_MENU = [
  { icon: UserPen, label: 'Cuenta' },
  { icon: Bell, label: 'Notificaciones' },
  { icon: LogOut, label: 'Salir' },
];
