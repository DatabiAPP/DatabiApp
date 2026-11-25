import { getReportTexts } from '@ikxvxn/databi-sharedtypes';

const reportTexts = getReportTexts('es');

export const es = {
  // Errores de validación genéricos
  ERR_REQUIRED_FIELD: (field: string) => `${field} es requerido`,

  // ExternalDb
  ERR_EXTERNAL_DB_NOT_FOUND: 'Base de datos externa no encontrada',
  ERR_EXTERNAL_DB_ID_REQUIRED: 'ID de base externa requerido',
  ERR_EXTERNAL_DB_ID_INVALID: 'ID de base externa inválido',
  ERR_EXTERNAL_DB_NAME_REQUIRED: 'El nombre de la base externa es requerido',
  ERR_EXTERNAL_DB_URL_REQUIRED: 'La URL de conexión es requerida',
  ERR_EXTERNAL_DB_DATA_REQUIRED: 'Datos de base externa requeridos',
  ERR_EXTERNAL_DB_UPDATE_REQUIRED: 'Datos de actualización requeridos',
  ERR_EXTERNAL_DB_COMPANY_MISMATCH: 'La conexión no pertenece a la compañía indicada',
  ERR_EXTERNAL_DB_CREATE_FAILED: 'Error al crear la base externa',
  ERR_TABLE_NOT_FOUND: (tableName: string) =>
    `Tabla "${tableName}" no encontrada en la base de datos`,
  ERR_TABLE_NOT_FOUND_GENERIC: 'Tabla no encontrada',
  ERR_TABLE_NAME_REQUIRED: 'Nombre de tabla requerido',
  ERR_TABLE_DATA_REQUIRED: 'Datos de la tabla requeridos',

  // Parameters
  PARAM_NAME_REQUIRED: 'El nombre del parámetro es requerido',
  PARAM_TYPE_REQUIRED: 'El tipo del parámetro es requerido',

  LOGICAL_RULE_EMPTY: 'La expresión debe ser una fórmula no vacía',
  LOGICAL_RULE_LENGTH: (limit: number) => `La fórmula excede el máximo de ${limit} caracteres`,
  LOGICAL_RULE_SYNTAX: 'La fórmula matemática no tiene una sintaxis válida',
  LOGICAL_RULE_DEPTH: (limit: number) => `La regla excede la profundidad máxima de ${limit}`,
  LOGICAL_RULE_CONSTANT: 'Las constantes de la fórmula deben ser números finitos',
  LOGICAL_RULE_FIELD: (name: string) => `Nombre de campo inválido: ${name}`,
  LOGICAL_RULE_CALCULATED_FIELD: (name: string) => `Nombre de campo calculado inválido: ${name}`,
  LOGICAL_RULE_UNARY: (operator: string) => `Operador unario no soportado: ${operator}`,
  LOGICAL_RULE_OPERATOR: (operator: string) => `Operador no soportado: ${operator}`,
  LOGICAL_RULE_NODE: (type: string) => `Elemento no soportado en la fórmula: ${type}`,
  LOGICAL_RULE_SUM: 'Solo se admite sum(Tabla.campo)',
  LOGICAL_RULE_SUM_REFERENCE: 'sum debe recibir una referencia Tabla.campo',
  LOGICAL_RULE_SUM_FIELD: 'La referencia de sum contiene un nombre inválido',
  LOGICAL_RULE_AGGREGATE:
    'Las expresiones agregadas solo admiten números, operaciones y sum(Tabla.campo)',
  LOGICAL_RULE_CYCLE: (field: string) => `Dependencia circular en ${field}`,

  // VirtualParams
  VIRTUALPARAM_NOT_FOUND: 'Parámetro enriquecido no encontrado',
  VIRTUALPARAM_SUGGESTIONS_TEXT_ONLY:
    'Las sugerencias solo están disponibles para parámetros de texto',
  VIRTUALPARAM_CONSOLIDATED_PREPARE_FAILED: 'No se pudo preparar el parámetro Cliente Consolidado',
  VIRTUALPARAM_LOGICAL_RULE_NOT_EDITABLE: (paramName: string) =>
    `El parámetro calculado "${paramName}" no es editable`,
  VIRTUALPARAM_DUPLICATE_NAME: 'Ya existe un parámetro enriquecido con ese nombre en esta tabla',
  VIRTUALPARAM_NAME_REQUIRED: 'El nombre del parámetro enriquecido es requerido',
  VIRTUALPARAM_TYPE_REQUIRED: 'El tipo del parámetro enriquecido es requerido',
  VIRTUALPARAM_POPULATION_METHOD_REQUIRED: 'El método de población es requerido',
  VIRTUALPARAM_MUST_BE_CONFIGURING:
    'El parámetro enriquecido debe estar en estado "configurando" para subir datos',
  VIRTUALPARAM_EXCEL_NO_SHEETS: 'El archivo Excel no contiene hojas',
  VIRTUALPARAM_EXCEL_NO_VALID_VALUES: 'El archivo Excel no contiene valores válidos para importar',
  VIRTUALPARAM_EXCEL_COLUMN_NOT_FOUND: (columnName: string) =>
    `Columna "${columnName}" no encontrada en el Excel`,
  VIRTUALPARAM_EXCEL_KEY_COLUMN_NOT_FOUND: (columnName: string) =>
    `Columna de identificador "${columnName}" no encontrada en el Excel`,
  VIRTUALPARAM_TABLE_NO_UNIQUE_KEY: (tableName: string) =>
    `La tabla "${tableName}" no tiene clave única definida`,
  VIRTUALPARAM_EXCEL_INVALID_VALUES: (rows: string) =>
    `El archivo contiene valores inválidos en las filas: ${rows}`,
  VIRTUALPARAM_EXCEL_EMPTY_VALUES: (rows: string) =>
    `El archivo contiene celdas vacías en la columna del parámetro en las filas: ${rows}`,
  ERR_VALID_EXCEL_FILE: 'El archivo Excel no es válido o está vacío',
  VIRTUALPARAM_ROW_KEY_REQUIRED: 'El identificador de la fila (rowKey) es requerido',
  VIRTUALPARAM_VALUES_REQUIRED: 'Se requiere al menos un valor de parámetro para actualizar',
  VIRTUALPARAM_ROW_NOT_FOUND: (rowKey: string) => `No se encontró la fila con clave "${rowKey}"`,
  VIRTUALPARAM_NO_VALID_VALUES_ROW: 'Ninguno de los valores enviados es válido para esta fila',
  ERR_COUNTRY_INVALID: 'El país seleccionado no es válido o está inactivo',
  ERR_LOCATION_COUNTRY_RESTRICTED:
    'Provincia, cantón y distrito solo están disponibles para Costa Rica',

  // Validación de defaultValue de parámetros enriquecidos
  ERR_INVALID_DEFAULT_VALUE_NUMERIC_CONTINUOUS: 'El valor por defecto debe ser un número válido',
  ERR_INVALID_DEFAULT_VALUE_NUMERIC_DISCRETE: 'El valor por defecto debe ser un número entero',
  ERR_INVALID_DEFAULT_VALUE_DISCRETE_RANGE:
    'El valor por defecto está fuera del rango de valores discretos permitido',
  ERR_INVALID_DEFAULT_VALUE_CATEGORY_TYPE: 'El valor por defecto de una categoría debe ser texto',
  ERR_INVALID_DEFAULT_VALUE_CATEGORY_NOT_FOUND:
    'El valor por defecto no coincide con ninguna de las categorías definidas',
  ERR_INVALID_DEFAULT_VALUE_GEOLOCATION_TYPE:
    'El valor por defecto de una geolocalización debe ser un objeto',
  ERR_INVALID_DEFAULT_VALUE_GEOLOCATION_COORDS:
    'La geolocalización debe incluir provinceId, cantonId y districtId numéricos',
  ERR_INVALID_DEFAULT_VALUE_GEOLOCATION_RANGE:
    'Las coordenadas de la geolocalización están fuera de rango',
  ERR_INVALID_DEFAULT_VALUE_TEXT_TYPE: 'El valor por defecto debe ser texto',
  ERR_UNKNOWN_PARAMETER_TYPE: 'Tipo de parámetro desconocido',

  // Company
  ERR_COMPANY_NOT_FOUND: 'Compañía no encontrada',
  ERR_COMPANY_ID_REQUIRED: 'ID de compañía requerido',
  ERR_COMPANY_ACCESS_DENIED: 'No tienes acceso a esta compañía',
  ERR_COMPANY_NAME_REQUIRED: 'El nombre de la compañía es requerido',
  ERR_BODY_EMPTY: 'Body vacío',
  ERR_COMPANY_NO_TENANT_DB: 'La compañía no tiene una base de datos asignada',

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
  ERR_ITEM_IMPORT_INVALID: (field: string) => `El artículo de origen contiene un campo inválido: ${field}.`,
  ERR_TABLE_IMPORT_IDENTITY_CONFLICT: 'Dos registros de origen tienen la misma identidad y no se pudo determinar cuál es el vigente.',
  ERR_SESSION_FAILED: 'No se pudo iniciar sesión de base de datos',
  ERR_CRON_UNAUTHORIZED: 'No autorizado',
  ERR_ORIGIN_NOT_ALLOWED: 'Origen no permitido',
  ERR_VALIDATION: (path: string, reason: string) => `Datos inválidos en "${path}": ${reason}`,
  ERR_PAYLOAD_TOO_DEEP: 'La solicitud tiene una estructura demasiado anidada',
  ERR_RATE_LIMITED: 'Demasiadas solicitudes. Espera unos minutos e intenta de nuevo.',
  ERR_CSRF_BLOCKED: 'Petición bloqueada: no proviene de un origen de confianza',

  // General
  ERR_DUPLICATE_ENTITY: 'Entidad ya existe (duplicate key)',
  ERR_INTERNAL: 'Error interno del servidor',
  ERR_DELETION_QUEUED: 'Eliminación en cola mientras la sincronización está activa',
  ERR_FIELD_NOT_DATE: (field: string) =>
    `El campo "${field}" debe ser de tipo Date para la sincronización`,

  // Excel - Validaciones y Textos
  EXCEL_CATEGORY_INVALID_VALUE: 'Valor inválido',
  EXCEL_CATEGORY_INVALID_ERROR: 'Seleccione una opción válida',
  EXCEL_NUMERIC_DISCRETE_INVALID_VALUE: 'Valor inválido',
  EXCEL_NUMERIC_DISCRETE_INVALID_ERROR: 'Ingrese un número entero válido',
  EXCEL_GEO_INSTRUCTIONS_TITLE: 'Instrucciones — Campos de Geolocalización',
  EXCEL_GEO_FORMAT_LABEL: 'Formato:',
  EXCEL_GEO_FORMAT_INSTRUCTION:
    'Solo el código de distrito. La provincia y el cantón se deducen automáticamente.',
  EXCEL_GEO_EXAMPLE_LABEL: 'Ejemplo:',

  // Geo
  GEO_INVALID_PROVINCIA_ID: 'ID de provincia inválido',
  GEO_INVALID_CANTON_ID: 'ID de cantón inválido',
  GEO_INVALID_DISTRITO_ID: 'ID de distrito inválido',
  GEO_PROVINCIA_NOT_FOUND: 'Provincia no encontrada',
  GEO_CANTON_NOT_FOUND: 'Cantón no encontrado',
  GEO_DISTRITO_NOT_FOUND: 'Distrito no encontrado',
  GEO_ALREADY_SYNCED: 'Los datos geográficos ya fueron cargados',
  GEO_INVALID_CODIGO_POSTAL: 'Código postal inválido',
  GEO_CODIGO_POSTAL_NOT_FOUND: 'Código postal no encontrado',

  // Auth
  AUTH_INVALID_TOKEN: 'Token de autenticación inválido o expirado',
  AUTH_SESSION_REQUIRED: 'Sesión requerida. Inicia sesión para continuar.',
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
  AUTH_OAUTH_STATE_INVALID:
    'La solicitud de inicio de sesión no es válida o expiró. Intenta de nuevo.',
  AUTH_INPUT_INVALID: 'Los datos enviados no son válidos',
  AUTH_EMAIL_NOT_VERIFIED:
    'Debes confirmar tu correo electrónico antes de iniciar sesión. Revisa tu bandeja de entrada.',
  AUTH_VERIFICATION_TOKEN_INVALID:
    'El enlace de verificación no es válido, ya fue usado o venció. Si tu cuenta ya está verificada, inicia sesión; si no, solicita uno nuevo.',
  AUTH_INVITATION_TOKEN_INVALID:
    'El enlace de invitación no es válido, ya fue usado o venció. Solicita que te envíen una invitación nueva.',
  AUTH_VERIFICATION_RESENT:
    'Si existe una cuenta pendiente de verificar con ese correo, enviamos un nuevo enlace.',
  AUTH_RESET_TOKEN_INVALID:
    'El enlace para restablecer la contraseña no es válido, ya fue usado o venció. Solicita uno nuevo.',
  AUTH_RESET_REQUESTED:
    'Si existe una cuenta con ese correo, enviamos un enlace para restablecer la contraseña. Revisa tu bandeja de entrada.',
  AUTH_PASSWORD_REUSED: 'La contraseña nueva no puede ser igual a la actual.',
  AUTH_CURRENT_PASSWORD_INCORRECT: 'La contraseña actual es incorrecta.',
  AUTH_PASSWORD_CHANGE_UNAVAILABLE: 'Esta cuenta no tiene una contraseña local para cambiar.',
  AUTH_PASSWORD_CHANGE_CONFLICT:
    'La contraseña cambió mientras procesábamos la solicitud. Inicia sesión e inténtalo de nuevo.',
  AUTH_MAIL_UNAVAILABLE:
    'El envío de correos no está disponible en este momento. Intenta más tarde.',
  AUTH_ADMIN_INVITATION_REQUIRES_VERIFICATION:
    'La creación de usuarios por invitación requiere activar ADMIN_USER_EMAIL_VERIFICATION_REQUIRED.',
  AUTHORIZATION_POLICY_UNAVAILABLE: 'El servicio de permisos no está disponible.',
  AUTHORIZATION_POLICY_CONFLICT:
    'La matriz de permisos cambió mientras la editabas. Recarga la página y vuelve a intentar.',
  AUTHORIZATION_PROTECTED_GRANT: 'Este permiso está protegido y no se puede modificar.',
  AUTHORIZATION_REVISION_NOT_FOUND: 'La versión de la matriz de permisos no existe.',
  AUTHORIZATION_INVALID_INPUT: 'Los datos de autorización no son válidos.',
  AUTHORIZATION_ADMIN_ROLE_RESTRICTED:
    'El rol Admin solo puede asignarse a un administrador autorizado de Databi.',
  AUTHORIZATION_ADMIN_ROLE_MANAGE_RESTRICTED:
    'Solo un administrador puede quitar o degradar a otro administrador.',
  AUTHORIZATION_LAST_ADMIN: 'No se puede quitar o degradar al último administrador de la empresa.',
  AUTHORIZATION_ASSIGNMENT_NOT_FOUND: 'No se encontró la asignación del usuario en la empresa.',
  AUTHORIZATION_ALREADY_ASSIGNED:
    'Uno o más usuarios ya tienen un rol en esta empresa. Usa «Cambiar rol» para editarlo.',
  AUTHORIZATION_USER_NOT_FOUND: 'No se encontró el usuario.',
  AUTHORIZATION_USER_DELETE_SELF: 'No puedes eliminar tu propia cuenta.',
  AUTHORIZATION_USER_LAST_ADMIN:
    'No se puede eliminar al último administrador de una empresa.',
  AUTH_GOOGLE_EMAIL_UNVERIFIED: 'Google no confirma que ese correo esté verificado.',
  AUTH_EMAIL_INVALID: 'El correo electrónico no es válido',
  AUTH_PASSWORD_WEAK: (reasons: string[]) =>
    `La contraseña no cumple la política de seguridad: ${reasons.join('; ')}.`,
  PASSWORD_RULES: {
    min_length: 'debe tener al menos 12 caracteres',
    max_bytes: 'es demasiado larga (máximo 72 bytes)',
    control_chars: 'no puede contener caracteres de control',
    char_classes:
      'combina mayúsculas, minúsculas, números y símbolos (al menos 3 tipos) o usa una frase de 16 o más caracteres',
    distinct_chars: 'usa más caracteres distintos',
    repeated_run: 'no repitas el mismo carácter más de 3 veces seguidas',
    sequence: 'evita secuencias como 12345, abcde o qwerty',
    common_password: 'es una contraseña común o predecible',
    personal_info: 'no puede contener tu correo ni información personal de tu cuenta',
  },

  // Reports
  REPORT_START_DATE_REQUIRED: 'startDate es requerido',
  REPORT_END_DATE_REQUIRED: 'endDate es requerido',
  REPORT_KEY_REQUIRED: 'La clave del reporte es requerida',
  REPORT_NOT_FOUND: 'Reporte no encontrado',
  REPORT_SOURCE_UNSUPPORTED: 'La fuente de datos no ofrece reportes',
  REPORT_MISSING_OPERAND_COLUMN: (expression: string) =>
    `Falta la columna de cálculo ${expression}`,
  REPORT_DATE_FORMAT: (field: string) => `${field} debe tener formato DD-MM-YYYY`,
  REPORT_DATE_INVALID: (field: string) => `${field} no es válida`,
  REPORT_DATE_RANGE_INVALID: 'startDate debe ser menor o igual que endDate',
  REPORT_GROUP_BY_INVALID: 'El criterio de agrupación no es válido',
  REPORT_FILTER_INVALID: 'Uno de los filtros del reporte no es válido',
  REPORT_GROUP_PARAMETER_UNAVAILABLE:
    'El parámetro de agrupación no está disponible para este reporte',
  REPORT_FILTER_PARAMETER_UNAVAILABLE:
    'El parámetro de filtro no está disponible para este reporte',
  REPORT_GROUP_EMPTY_VALUE: 'Sin valor',
  REPORT_GROUP_TOTAL: 'Total',
  REPORT_TOTAL_GENERAL: 'Total general',
  REPORT_HOME_CURRENCY_SUMMARY: reportTexts.consolidatedHomeCurrency,
  REPORT_HOME_CURRENCY_APPROXIMATE: reportTexts.consolidatedHomeCurrencyApproximate,
  REPORT_HOME_CURRENCY_UNAVAILABLE: reportTexts.unavailableAmount,
  REPORT_UNKNOWN_CURRENCY: 'Moneda no encontrada',
  REPORT_ALL_CUSTOMERS: 'Todos',
  REPORT_OPERAND_NOT_CONFIGURED: (field: string) => `Campo o regla no configurado: ${field}`,
  REPORT_INVALID_AMOUNTS: (field: string, count: number, currency: string) =>
    `${field}: ${count} documento(s) con monto ausente o no numérico (${currency}). Verifica los campos configurados y sincroniza la fuente.`,
  REPORT_NO_CUSTOMER: 'Sin cliente',
  REPORT_COLUMN_LABELS: reportTexts.columnLabels,
  REPORT_ALIASES: reportTexts.reportAliases,
  REPORT_EXTERNAL_DB_NOT_FOUND: 'Conexión externa de reportes no encontrada',
  REPORT_PAYMENT_TABLE_NOT_FOUND:
    'No se encontró una tabla de pagos configurada para ejecutar este reporte',
  REPORT_PAYMENT_FIELDS_NOT_CONFIGURED:
    'La tabla de pagos no tiene configurados fecha, cliente y monto',
  REPORT_CUSTOMER_TABLE_NOT_FOUND:
    'No se encontró una tabla de clientes configurada para ejecutar este reporte',
  REPORT_CUSTOMER_FIELDS_NOT_CONFIGURED:
    'La tabla de clientes no tiene configurados alias, nombre, contacto, teléfono, correo, saldo y límite de crédito',
  REPORT_ITEM_TABLE_NOT_FOUND:
    'No se encontró una tabla de artículos configurada para ejecutar este reporte',
  REPORT_INVOICE_LINE_TABLE_NOT_FOUND:
    'No se encontró una tabla de líneas de factura configurada para ejecutar este reporte',
  REPORT_INVOICE_TABLE_NOT_FOUND:
    'No se encontró una tabla de facturas configurada para ejecutar este reporte',
  REPORT_TEMPLATE_NOT_FOUND: 'Plantilla de reporte no encontrada',
  REPORT_SNAPSHOT_NOT_FOUND: 'Snapshot de reporte no encontrado',
  REPORT_EXPORT_FORMAT_INVALID: 'Formato de exportación no válido',
  REPORT_EXPORT_FORMAT_UNSUPPORTED: 'Formato de exportación no soportado',
  REPORT_SNAPSHOT_GENERATION_FAILED: 'No se pudo generar el snapshot del reporte',
  REPORT_SNAPSHOT_NOT_READY: 'El archivo de reporte todavía se está generando',
  REPORT_SNAPSHOT_DOWNLOAD_FAILED: 'No se pudo descargar el archivo de reporte',
  REPORT_STORAGE_NOT_CONFIGURED:
    'El almacenamiento de reportes no está configurado. Contacta al administrador para habilitar la generación, descarga y vista previa de archivos.',
  REPORT_TEMPLATE_NAME_ALREADY_EXISTS: 'Ya existe una plantilla con ese nombre',
} as const;
