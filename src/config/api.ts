export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
export const COMPANY_ID = process.env.NEXT_PUBLIC_COMPANY_ID || '691a633ffb8f9654ce33af92';
export const COMPANY_PATH = process.env.NEXT_PUBLIC_COMPANY_PATH || '/companies';
export const EXTERNAL_DBS_PATH = process.env.NEXT_PUBLIC_EXTERNAL_DBS_PATH || '/external-dbs';
export const TABLE_DATA_PATH = process.env.NEXT_PUBLIC_TABLE_DATA_PATH || '/table-data';

// Auth
export const AUTH_PATH = '/auth';
export const AUTH_LOGIN_PATH = `${AUTH_PATH}/login`;
export const AUTH_REGISTER_PATH = `${AUTH_PATH}/register`;
export const AUTH_GOOGLE_START_PATH = `${AUTH_PATH}/google/start`;
export const AUTH_GOOGLE_CALLBACK_PATH = `${AUTH_PATH}/google/callback`;
export const AUTH_SESSION_PATH = `${AUTH_PATH}/session`;
export const AUTH_LOGOUT_PATH = `${AUTH_PATH}/logout`;

// Companies
export const COMPANIES_BY_IDS_PATH = `${COMPANY_PATH}/by-ids`;
export const COMPANY_BUSINESSES_PATH = (companyId: string) => `${COMPANY_PATH}/${companyId}/businesses`;

// Geographic data
export const GEO_PATH = '/geo';
export const GEO_PROVINCIAS_PATH = `${GEO_PATH}/provincias`;
export const GEO_CANTONES_PATH = (idProvincia: number) => `${GEO_PATH}/provincias/${idProvincia}/cantones`;
export const GEO_DISTRITOS_PATH = (idCanton: number) => `${GEO_PATH}/cantones/${idCanton}/distritos`;
