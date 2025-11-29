export const es = {
  common: {
    save: 'Guardar',
    cancel: 'Cancelar',
    delete: 'Eliminar',
  },

  navbar: {
    main: [
      {
        key: 'reports',
        label: 'Reportes',
        submenu: [
          { key: 'sales', label: 'Ventas' },
          { key: 'purchases', label: 'Compras' },
          { key: 'inventory', label: 'Inventarios' },
          { key: 'general', label: 'General' },
        ],
      },
      {
        key: 'graphics',
        label: 'Análisis Gráfico',
        submenu: [
          { key: 'sales', label: 'Ventas' },
          { key: 'purchases', label: 'Compras' },
          { key: 'inventory', label: 'Inventarios' },
          { key: 'general', label: 'General' },
        ],
      },
    ],

    secondaryMenu: [
      { key: 'configuration', label: 'Centro de ajustes' },
      { key: 'log', label: 'Registro' },
      { key: 'suggestions', label: 'Sugerencias' },
    ],

    userMenu: [
      { key: 'account', label: 'Cuenta' },
      { key: 'notifications', label: 'Notificaciones' },
      { key: 'logout', label: 'Salir' },
    ],
  },

  configurationCenter: [
    {
      key: 'dataSources',
      title: 'Fuentes de Datos',
      description:
        'Administra las conexiones a las bases de datos y otras fuentes de datos externas.',
      actionLabel: 'Gestionar',
    },
    {
      key: 'parameters',
      title: 'Parámetros Enriquecidos',
      description:
        'Configura los parámetros enriquecidos para personalizar los reportes y análisis.',
      actionLabel: 'Editar',
    },
    {
      key: 'userManagement',
      title: 'Gestión de Usuarios',
      description: 'Crea, edita y gestiona los usuarios del sistema y sus permisos.',
      actionLabel: 'Administrar',
    },
    {
      key: 'userRoles',
      title: 'Roles de Usuario',
      description:
        'Define y asigna roles a los usuarios para controlar el acceso y las funcionalidades disponibles.',
      actionLabel: 'Configurar',
    },
    {
      key: 'notifications',
      title: 'Notificaciones',
      description:
        'Configura las preferencias de notificación para diferentes eventos del sistema.',
      actionLabel: 'Ajustar',
    },
    {
      key: 'reportTemplates',
      title: 'Plantillas de Reportes',
      description: 'Crea y personaliza plantillas para los reportes generados por el sistema.',
      actionLabel: 'Personalizar',
    },
  ],

  pages: {
    configurationCenter: {
      title: 'Centro de Ajustes',
      description: 'Administra la configuración de tu sistema.',
    },
  },
};

export default es;
