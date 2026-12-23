// Todas las peticiones al backend pasan por el rewrite same-origin `/backend/*`
// (ver next.config.ts) para que la cookie de sesión sea first-party en producción.
export const API_BASE_URL = '/backend';
export const COMPANY_PATH = process.env.NEXT_PUBLIC_COMPANY_PATH || '/companies';
export const EXTERNAL_DBS_PATH = process.env.NEXT_PUBLIC_EXTERNAL_DBS_PATH || '/external-dbs';
export const TABLE_DATA_PATH = process.env.NEXT_PUBLIC_TABLE_DATA_PATH || '/table-data';
export const VIEW_PREFERENCES_PATH =
  process.env.NEXT_PUBLIC_VIEW_PREFERENCES_PATH || '/view-preferences';

// File upload constraints
export const MAX_FILE_SIZE_MB = Number(process.env.NEXT_PUBLIC_MAX_FILE_SIZE_MB) || 50;
export const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
export const VALID_FILE_TYPES = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
];
export const TABLE_PARAMETER_TEMPLATE_PATH = (externalDbId: string, tableName: string) =>
  `${TABLE_DATA_PATH}/${externalDbId}/${encodeURIComponent(tableName)}/parameter-template`;

export const TABLE_ALL_PARAMS_TEMPLATE_PATH = (externalDbId: string, tableName: string) =>
  `${TABLE_DATA_PATH}/${externalDbId}/${encodeURIComponent(tableName)}/all-params-template`;

export const TABLE_ROW_PARAMS_PATH = (externalDbId: string, tableName: string, rowKey: string) =>
  `${TABLE_DATA_PATH}/${externalDbId}/${encodeURIComponent(tableName)}/${encodeURIComponent(rowKey)}/params`;

export const TABLE_PARAMETER_CELL_PATH = (
  externalDbId: string,
  tableName: string,
  rowKey: string,
  parameterId: string
) =>
  `${TABLE_DATA_PATH}/${externalDbId}/${encodeURIComponent(tableName)}/${encodeURIComponent(
    rowKey
  )}/virtual-params/${parameterId}`;

export const TABLE_PARAMETER_BATCH_PATH = (
  externalDbId: string,
  tableName: string,
  parameterId: string
) =>
  `${TABLE_DATA_PATH}/${externalDbId}/${encodeURIComponent(
    tableName
  )}/virtual-params/${parameterId}/bulk`;

export const TABLE_ROW_READ_PATH = (externalDbId: string, tableName: string, rowKey: string) =>
  `${TABLE_DATA_PATH}/${externalDbId}/${encodeURIComponent(tableName)}/${encodeURIComponent(rowKey)}/consulted`;

export const TABLE_PARAM_SUGGESTIONS_PATH = (
  externalDbId: string,
  tableName: string,
  paramName: string
) =>
  `${TABLE_DATA_PATH}/${externalDbId}/${encodeURIComponent(tableName)}/${encodeURIComponent(
    paramName
  )}/suggestions`;

export const VIRTUAL_PARAMS_UPLOAD_ALL_PATH = (externalDbId: string, tableName: string) =>
  `${VIRTUAL_PARAMS_PATH}/upload-all/${externalDbId}/${encodeURIComponent(tableName)}`;

// Auth
export const AUTH_PATH = '/auth';
export const AUTH_LOGIN_PATH = `${AUTH_PATH}/login`;
export const AUTH_REGISTER_PATH = `${AUTH_PATH}/register`;
export const AUTH_GOOGLE_START_PATH = `${AUTH_PATH}/google/start`;
export const AUTH_GOOGLE_CALLBACK_PATH = `${AUTH_PATH}/google/callback`;
export const AUTH_VERIFY_EMAIL_PATH = `${AUTH_PATH}/verify-email`;
export const AUTH_ACCEPT_INVITATION_PATH = `${AUTH_PATH}/accept-invitation`;
export const AUTH_RESEND_VERIFICATION_PATH = `${AUTH_PATH}/resend-verification`;
export const AUTH_FORGOT_PASSWORD_PATH = `${AUTH_PATH}/forgot-password`;
export const AUTH_RESET_PASSWORD_PATH = `${AUTH_PATH}/reset-password`;
export const AUTH_ACCOUNT_PATH = `${AUTH_PATH}/account`;
export const AUTH_CHANGE_PASSWORD_PATH = `${AUTH_PATH}/change-password`;
export const AUTH_SESSION_PATH = `${AUTH_PATH}/session`;
export const AUTH_LOGOUT_PATH = `${AUTH_PATH}/logout`;

// Companies
export const COMPANIES_BY_IDS_PATH = `${COMPANY_PATH}/by-ids`;
export const COMPANY_BUSINESSES_PATH = (companyId: string) =>
  `${COMPANY_PATH}/${companyId}/businesses`;

// Geographic data
export const GEO_PATH = '/geo';
export const GEO_PROVINCIAS_PATH = `${GEO_PATH}/provincias`;
export const GEO_CANTONES_PATH = (idProvincia: number) =>
  `${GEO_PATH}/provincias/${idProvincia}/cantones`;
export const GEO_DISTRITOS_PATH = (idCanton: number) =>
  `${GEO_PATH}/cantones/${idCanton}/distritos`;
export const GEO_DISTRITO_ANCESTRY_PATH = (idDistrito: number) =>
  `${GEO_PATH}/distritos/${idDistrito}/ancestry`;
export const GEO_CODIGO_POSTAL_ANCESTRY_PATH = (codigoPostal: number) =>
  `${GEO_PATH}/codigos-postales/${codigoPostal}`;
export const COUNTRIES_PATH = '/countries';

// Virtual Parameters
export const VIRTUAL_PARAMS_PATH = process.env.NEXT_PUBLIC_VIRTUAL_PARAMS_PATH || '/virtual-params';
export const VIRTUAL_PARAM_BY_ID_PATH = (id: string) => `${VIRTUAL_PARAMS_PATH}/${id}`;
export const VIRTUAL_PARAMS_BY_DB_PATH = (externalDbId: string) =>
  `${VIRTUAL_PARAMS_PATH}?externalDbId=${externalDbId}`;
export const VIRTUAL_PARAMS_BY_TABLE_PATH = (externalDbId: string, tableName: string) =>
  `${VIRTUAL_PARAMS_PATH}?externalDbId=${externalDbId}&tableName=${encodeURIComponent(tableName)}`;
