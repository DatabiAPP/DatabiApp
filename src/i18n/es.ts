const DATA_SOURCES_COMMMON_TITLE = 'Fuentes de Datos';
const DATA_SOURCES_COMMON_DESCRIPTION =
  'Administra las conexiones a las bases de datos y otras fuentes de datos externas.';

export const es = {
  common: {
    save: 'Guardar',
    cancel: 'Cancelar',
    delete: 'Eliminar',
    search: 'Buscar',
    add: 'Agregar',
    previous: 'Anterior',
    next: 'Siguiente',
    ariaLabels: {
      clearSearch: 'Limpiar búsqueda',
      goToPage: 'Ir a página',
    },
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
      title: DATA_SOURCES_COMMMON_TITLE,
      description: DATA_SOURCES_COMMON_DESCRIPTION,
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
    dataSources: {
      title: DATA_SOURCES_COMMMON_TITLE,
      description: DATA_SOURCES_COMMON_DESCRIPTION,
      subtitle: 'Fuentes enlazadas a tu sistema',
      searchPlaceholder: 'Buscar fuentes...',
      addButton: 'Agregar nueva fuente de datos',
      addButtonShort: 'Agregar',
      noResults: 'No se encontraron fuentes de datos que coincidan con los filtros.',
      noExternalSources: 'No hay fuentes de datos conectadas.',
      filterByStatus: 'Filtrar por estado',
      filterBySource: 'Filtrar por fuente',
      showFilters: 'Mostrar filtros',
      hideFilters: 'Ocultar filtros',
      resetFilters: 'Limpiar filtros',
      allStatuses: 'Todos los estados',
      allSources: 'Todas las fuentes',
      pagination: {
        ariaLabel: 'Paginación de fuentes de datos',
      },
      status: {
        active: 'Activa',
        syncing: 'Sincronizando',
        error: 'Error',
        inactive: 'Inactiva',
        incomplete: 'Incompleta',
        unknown: 'Desconocido',
      },
      ariaLabels: {
        search: 'Buscar fuentes de datos',
        dataSource: 'Fuente de datos',
        status: 'Estado',
      },
      serverError: 'Error de servidor al cargar las fuentes de datos.',
    },
  },
};

export default es;
