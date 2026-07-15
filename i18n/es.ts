export const es = {
  // Errores de validación genéricos
  ERR_REQUIRED_FIELD: (field: string) => `${field} es requerido`,

  // ExternalDb
  ERR_EXTERNAL_DB_NOT_FOUND: 'Base de datos externa no encontrada',
  ERR_EXTERNAL_DB_ID_REQUIRED: 'ID de base externa requerido',
  ERR_EXTERNAL_DB_NAME_REQUIRED: 'El nombre de la base externa es requerido',
  ERR_EXTERNAL_DB_URL_REQUIRED: 'La URL de conexión es requerida',
  ERR_EXTERNAL_DB_DATA_REQUIRED: 'Datos de base externa requeridos',
  ERR_EXTERNAL_DB_UPDATE_REQUIRED: 'Datos de actualización requeridos',
  ERR_EXTERNAL_DB_CREATION_FAILED: 'Error al crear la base externa',
  ERR_EXTERNAL_DB_COMPANY_MISMATCH: 'La conexión no pertenece a la compañía indicada',
  ERR_COMPANY_NO_TENANT_DB: 'La compañía no tiene una base de datos asignada',

  // Tables
  ERR_TABLE_NOT_FOUND: (tableName: string) =>
    `Tabla "${tableName}" no encontrada en la base de datos`,
  ERR_TABLE_NOT_FOUND_GENERIC: 'Tabla no encontrada',
  ERR_TABLE_NAME_REQUIRED: 'Nombre de tabla requerido',
  ERR_TABLE_DATA_REQUIRED: 'Datos de la tabla requeridos',

  // Company
  ERR_COMPANY_NOT_FOUND: 'Compañía no encontrada',
  ERR_COMPANY_ID_REQUIRED: 'ID de compañía requerido',
  ERR_COMPANY_NAME_REQUIRED: 'El nombre de la compañía es requerido',
  ERR_BODY_EMPTY: 'Body vacío',

  // Business
  ERR_BUSINESS_ID_REQUIRED: 'ID de negocio requerido',
  ERR_BUSINESS_NAME_REQUIRED: 'El nombre del negocio es requerido',
  ERR_BUSINESS_NOT_FOUND: 'Negocio no encontrado',

  // Origin
  ERR_ORIGIN_NOT_SUPPORTED: 'Tipo de fuente de origen no soportado',
  ERR_ORIGIN_REQUIRED: 'Tipo de fuente de origen es requerido',
  ERR_ORIGIN_URL_REQUIRED: 'URL de conexión requerido',

  // Params/Validation
  ERR_TABLE_NO_PARAMS: (tableName: string) =>
    `La tabla "${tableName}" no tiene parámetros definidos`,
  ERR_TABLE_UNIQUE_KEY: (tableName: string, count: number) =>
    `La tabla "${tableName}" debe tener exactamente un campo marcado como clave única. Encontrados: ${count}`,

  // Sync
  ERR_SYNC_IN_PROGRESS: (dbName: string) => `${dbName} - Sincronización ya en progreso`,
  ERR_SESSION_FAILED: 'No se pudo iniciar sesión de base de datos',
  ERR_CRON_UNAUTHORIZED: 'No autorizado',

  // General
  ERR_DUPLICATE_ENTITY: 'Entidad ya existe (duplicate key)',
  ERR_INTERNAL: 'Error interno del servidor',
  ERR_DELETION_QUEUED: 'Eliminación en cola mientras la sincronización está activa',
  ERR_FIELD_NOT_DATE: (field: string) =>
    `El campo "${field}" debe ser de tipo Date para la sincronización`,

  // Geo
  GEO_INVALID_PROVINCIA_ID: 'ID de provincia inválido',
  GEO_INVALID_CANTON_ID: 'ID de cantón inválido',
  GEO_PROVINCIA_NOT_FOUND: 'Provincia no encontrada',
  GEO_CANTON_NOT_FOUND: 'Cantón no encontrado',
  GEO_ALREADY_SYNCED: 'Los datos geográficos ya fueron cargados',

  // Auth
  AUTH_INVALID_TOKEN: 'Token de autenticación inválido o expirado',
  AUTH_INVALID_CREDENTIALS: 'Email o contraseña incorrectos',
  AUTH_EMAIL_ALREADY_EXISTS: 'El correo electrónico ya está registrado',
  AUTH_REGISTER_FAILED: 'Error al crear la cuenta',
  AUTH_BUSINESS_NAME_REQUIRED: 'El nombre del negocio es requerido',
  AUTH_COMPANY_NAME_REQUIRED: 'El nombre de la compañía es requerido',
  AUTH_COMPANY_TYPE_REQUIRED: 'El tipo de compañía es requerido',
  AUTH_EMAIL_REQUIRED: 'Email requerido',
  AUTH_PASSWORD_REQUIRED: 'Contraseña requerida',
  AUTH_CODE_REQUIRED: 'Código de autorización requerido',
  AUTH_DOMAIN_NOT_ALLOWED: 'El dominio de tu cuenta no está autorizado para acceder a Databi',
  AUTH_USER_NOT_PROVISIONED: 'Tu cuenta no ha sido habilitada. Contacta al administrador.',
} as const;
