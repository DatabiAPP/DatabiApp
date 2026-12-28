import type { IPaginatedResponse } from '@ikxvxn/databi-sharedtypes-base';

export const REQUIRED_PARAMETER_PROVIDER = 'quickbooks_desktop' as const;

export interface CompanyRequiredParameterConfig {
  companyId: string;
  provider: typeof REQUIRED_PARAMETER_PROVIDER;
  tableName: string;
  parameterNames: string[];
  unsupportedParameterNames: string[];
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface UpdateCompanyRequiredParametersPayload {
  parameterNames: string[];
}

export interface TableRequiredParameterStatus {
  requiredParameterNames: string[];
  incompleteRowCount: number;
  missingRequiredParameterCounts?: Record<string, number>;
}

export interface RequiredParameterRowMetadata {
  missingRequiredParameters: string[];
}

export type TableDataRequiredParameterResponse<T> = IPaginatedResponse<T> & {
  requiredParameterStatus?: TableRequiredParameterStatus;
};

declare module '@ikxvxn/databi-sharedtypes-base' {
  interface ITableDataRequest {
    incompleteOnly?: boolean;
    missingRequiredParameter?: string;
  }
}
