const DATA_SOURCES_COMMMON_TITLE = 'Fuentes de datos';
const DATA_SOURCES_COMMON_DESCRIPTION =
  'Administra las conexiones a las bases de datos y otras fuentes de datos externas.';

export const es = {
  common: {
    save: 'Guardar',
    update: 'Actualizar',
    cancel: 'Cancelar',
    delete: 'Eliminar',
    search: 'Buscar',
    add: 'Agregar',
    previous: 'Anterior',
    next: 'Siguiente',
    ariaLabels: {
      clearSearch: 'Limpiar búsqueda',
      goToPage: 'Ir a página',
      edit: 'Editar',
      delete: 'Eliminar',
      loading: 'Cargando',
    },
    confirmModal: {
      title: 'Confirmar',
      description: '¿Estás seguro de que deseas continuar?',
      confirm: 'Confirmar',
      cancel: 'Cancelar',
      deleteTitle: 'Eliminar elemento',
      deleteDescription:
        '¿Estás seguro de que deseas eliminar este elemento? Esta acción no se puede deshacer.',
      deleteConfirm: 'Eliminar',
      deleteDataSourceTitle: 'Eliminar fuente de datos',
      deleteDataSourceDescription:
        'Esta acción eliminará la fuente de datos de manera irreversible. ¿Deseas continuar?',
    },
    errors: {
      unknown: 'Error desconocido',
      loadData: 'Error al cargar los datos',
      loadSchema: 'Error al cargar el esquema',
      loadDataSources: 'Error al cargar las fuentes de datos',
    },
  },

  navbar: {
    main: [
      {
        key: 'dataViewer',
        label: 'Visor de datos',
      },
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
        label: 'Análisis gráfico',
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
      title: 'Parámetros enriquecidos',
      description:
        'Configura los parámetros enriquecidos para personalizar los reportes y análisis.',
      actionLabel: 'Editar',
    },
    {
      key: 'userManagement',
      title: 'Gestión de usuarios',
      description: 'Crea, edita y gestiona los usuarios del sistema y sus permisos.',
      actionLabel: 'Administrar',
    },
    {
      key: 'userRoles',
      title: 'Roles de usuario',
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
      title: 'Plantillas de reportes',
      description: 'Crea y personaliza plantillas para los reportes generados por el sistema.',
      actionLabel: 'Personalizar',
    },
  ],

  pages: {
    configurationCenter: {
      title: 'Centro de ajustes',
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
        title: 'Agregar conexión de base de datos',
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
          selectTableLabel: 'Seleccionar tabla',
          selectPlaceholder: 'Seleccione una opción...',
          selectTableDisabledPlaceholder: 'Primero seleccione tablas en la sección anterior',
          selectModePlaceholder: 'Definir modo de actualización',
          selectFrequencyPlaceholder: 'Definir frecuencia de actualización',
          syncTitle: 'Configuración de sincronización',
          syncDescription: 'Defina cómo y cuándo se actualizarán los datos',
          syncModeLabel: 'Modo de actualización',
          syncFrequencyLabel: 'Periodicidad',
          tablesTitle: 'Selección de tablas a cargar',
          tablesDescription: 'Seleccione las tablas que desea sincronizar desde su base de datos',
          mappingTitle: 'Mapeos de campos',
          mappingDescription: 'Personalice los nombres de los campos según sus necesidades',
          noMappings: 'No hay mapeos configurados. Haga clic en "Agregar mapeo" para comenzar.',
          aliasPlaceholder: 'Nombre a mostrar...',
          originalFieldLabel: 'Campo original',
          aliasLabel: 'Alias',
          deactivateFieldLabel: 'Desactivar campo',
          reactivateFieldLabel: 'Reactivar campo',
          connectionTitle: 'URL de conexión de base de datos',
          connectionDescription: 'Configure la conexión a su base de datos externa',
          providerLabel: 'Fuente de origen de datos',
          connectionUrlPlaceholder: 'https://api.ejemplo.com/entrypoint',
          verifyButton: 'Verificar',
          selectProviderError: 'Debe seleccionar una fuente de origen de datos',
          urlRequired: 'La URL es obligatoria',
          urlInvalid: 'Debe comenzar con http o https (ej: https://api.ejemplo.com/entrypoint)',
          dataSourceNameLabel: 'Nombre de la fuente',
          dataSourceNamePlaceholder: 'Mi fuente de datos',
          dataSourceNameRequired: 'El nombre es obligatorio',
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
        saveMessages: {
          creatingDb: 'Creando base de datos externa...',
          success: 'Base de datos creada correctamente',
          error: 'Error al crear la base de datos',
          updatingDb: 'Actualizando base de datos externa...',
          updateSuccess: 'Base de datos actualizada correctamente',
          updateError: 'Error al actualizar la base de datos',
        },
        editTitle: 'Editar conexión de base de datos',
        editDescription: 'Modifica la configuración de tu fuente de datos',
        readOnlyNotice: 'Esta fuente no está activa. Solo puedes visualizar su configuración.',
        logTitle: 'Historial de actividad',
        logDescription: 'Registro de eventos y sincronizaciones',
        noLogs: 'No hay registros de actividad',
        logEvents: {
          connectionCreated: 'Conexión creada',
          syncStarted: 'Sincronización iniciada',
          syncCompleted: 'Sincronización completada',
          syncFailed: 'Sincronización fallida',
          configUpdated: 'Configuración actualizada',
        },
        logLabels: {
          event: 'Evento',
          date: 'Fecha',
          executedBy: 'Ejecutado por',
          details: 'Detalles',
        },
      },

      ariaLabels: {
        search: 'Buscar fuentes de datos',
        dataSource: 'Fuente de datos',
        status: 'Estado',
        loadingDataSource: 'Cargando fuente de datos',
      },
      serverError: 'Error de servidor al cargar las fuentes de datos.',
    },
    dataViewer: {
      title: 'Visor de datos',
      description: 'Consulta los datos importados de tus bases de datos externas',
      selectDb: 'Seleccione base de datos',
      selectTable: 'Seleccione tabla',
      dbPlaceholder: 'Seleccionar base de datos...',
      tablePlaceholder: 'Seleccionar tabla...',
      searchPlaceholder: 'Buscar en los datos...',
      noSelection: 'Selecciona una base de datos y tabla para ver los datos',
      noData: 'No hay datos para mostrar',
      loadingText: 'Cargando datos...',
      refreshButton: 'Refrescar datos',
      showingResults: 'Mostrando {count} de {total} registros',
      notSyncedTooltip: 'Esta tabla aún no ha sido sincronizada',
      boolTrue: 'Sí',
      boolFalse: 'No',
      pagination: {
        ariaLabel: 'Paginación de datos de tabla',
      },
      errors: {
        loadError: 'Error al cargar los datos',
        schemaError: 'Error al cargar el esquema de la tabla',
      },
    },

    register: {
      title: 'Crea tu empresa',
      subtitle:
        'Para completar tu perfil, ayúdanos a identificar tus empresas. Vas a poder revisar cada una de manera separada y ordenada.',
      back: 'Volver',
      next: 'Continuar',
      finish: 'Finalizar',
      step1: {
        question: '¿Qué tipo de empresa tienes?',
        juridica: 'Persona jurídica (Cédula jurídica)',
        fisica: 'Persona física (Cédula de identidad)',
      },
      step2: {
        name: 'Nombre empresa/persona',
        phone: 'Teléfono',
        province: 'Provincia',
        canton: 'Cantón',
        district: 'Distrito',
        idNumber: 'Número de identificación',
        email: 'Correo electrónico',
        economicActivity: 'Descripción de la actividad económica...',
      },
      step3: {
        subtitle: 'Último paso, crea tus credenciales de inicio de sesión para acceder a tu cuenta y completar tu registro.',
        email: 'Correo electrónico',
        password: 'Contraseña',
        confirmPassword: 'Confirmar contraseña',
      },
      errors: {
        emailInvalid: 'Correo electrónico inválido',
        idNumberInvalid: 'Debe ser exactamente 8 dígitos',
        passwordTooShort: 'La contraseña debe tener al menos 8 caracteres',
        passwordMismatch: 'Las contraseñas no coinciden',
        geoConnectionError: 'No se pudo conectar con el servicio en el servidor. Revisa tu conexión a internet e intenta más tarde.',
      },
    },

    login: {
      title: 'Ingrese a su cuenta',
      subtitle: 'Ingrese su email para entrar a su cuenta',
      emailLabel: 'Email',
      passwordLabel: 'Contraseña',
      forgotPassword: 'Olvidé mi contraseña',
      submitButton: 'Ingresar',
      submittingButton: 'Ingresando...',
      googleButton: 'Ingresar con Google',
      googleConnecting: 'Conectando...',
      noAccount: '¿No tienes cuenta de Databi?',
      createAccount: 'Crea una',
      errors: {
        generic: 'Error al iniciar sesión',
        google: 'Error al iniciar sesión con Google',
        emailRequired: 'Correo electrónico requerido',
        emailInvalid: 'Correo electrónico inválido',
        passwordRequired: 'Contraseña requerida',
        serverUnavailable: 'El servidor no está disponible. Por favor, intenta más tarde.',
      },
    },

    companyCreated: {
      title: '¡Tu empresa ha sido creada exitosamente!',
      confirm: 'Continuar',
    },

    businessSelector: {
      title: 'Selecciona tu negocio',
      subtitle: 'Selecciona el negocio con el que deseas trabajar o crea uno nuevo.',
      empty: 'Aún no tienes negocios registrados.',
      createBusiness: '¿Cómo se llama tu negocio?',
      continue: 'Continuar',
    },
  },
};

export default es;
