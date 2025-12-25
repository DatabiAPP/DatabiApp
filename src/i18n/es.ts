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

      modal: {
        title: 'Agregar conexión de Base de Datos',
        description:
          'Vincula una conexión a una base de datos externa para sincronizar información automáticamente',
        statusLabels: {
          active: 'Configuración de fuente completa',
          syncing: 'Fuente sincronizándose',
          error: 'No se pudo verificar la fuente',
          inactive: 'Actualización de fuente inactiva',
          incomplete: 'Configuración de fuente incompleta',
          unknown: 'Estado de fuente desconocido',
        },
        tableSelectionErrors: {
          atLeastOne: 'Debe seleccionar al menos una tabla para continuar',
        },
        mappingErrors: {
          atLeastOne: 'Debe configurar al menos un campo para esta tabla',
          atLeastOneEnabled: 'Debe activar al menos un campo en la tabla seleccionada.',
          emptyAlias: 'Hay alias vacíos. Complete todos los alias.',
          duplicateAlias: 'Existen alias duplicados en esta tabla. Use alias únicos.',
        },
        verifyErrors: {
          cannotVerify: 'No se pudo verificar la conexión. Revise la URL y el tipo de origen.',
          aborted: 'La verificación tardó demasiado y fue cancelada. Intente de nuevo.',
          general: 'Error en la verificación. Revise su conexión y vuelva a intentar.',
        },
        ui: {
          selectTableLabel: 'Seleccionar Tabla',
          selectPlaceholder: 'Seleccionar tabla...',
          selectTableDisabledPlaceholder: 'Primero seleccione tablas en la sección anterior',
          selectModePlaceholder: 'Definir modo de actualización',
          selectFrequencyPlaceholder: 'Definir frecuencia de actualización',
          syncTitle: 'Configuración de Sincronización',
          syncDescription: 'Defina cómo y cuándo se actualizarán los datos',
          syncModeLabel: 'Modo de Actualización',
          syncFrequencyLabel: 'Periodicidad',
          tablesTitle: 'Selección de Tablas a Cargar',
          tablesDescription: 'Seleccione las tablas que desea sincronizar desde su base de datos',
          mappingTitle: 'Mapeos de Campos',
          mappingDescription: 'Personalice los nombres de los campos según sus necesidades',
          noMappings: 'No hay mapeos configurados. Haga clic en "Agregar Mapeo" para comenzar.',
          aliasPlaceholder: 'Nombre a mostrar...',
          originalFieldLabel: 'Campo Original',
          aliasLabel: 'Alias',
          deactivateFieldLabel: 'Desactivar campo',
          reactivateFieldLabel: 'Reactivar campo',
          connectionTitle: 'Colección de Base de Datos',
          connectionDescription: 'Configure la conexión a su base de datos externa',
          providerLabel: 'Fuente de Origen de Datos',
          connectionUrlPlaceholder: 'https://api.ejemplo.com/entrypoint',
          verifyButton: 'Verificar',
          selectProviderError: 'Debe seleccionar una fuente de origen de datos',
          urlRequired: 'La URL es obligatoria',
          urlInvalid: 'Debe comenzar con http o https (ej: https://api.ejemplo.com/entrypoint)',
        },
        syncModes: {
          inactive: 'Desactivado',
          manual: 'Manual',
          automatic: 'Automático',
        },
        syncFrequencies: {
          daily: 'Diario',
          weekly: 'Semanal',
          monthly: 'Mensual',
        },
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
