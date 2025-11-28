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
};

export default es;
