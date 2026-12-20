import type { AutomaticSyncMode, DataSourceStatus, SyncMode, TypeOfOrigin } from "./dataSourceEnums";
import type { SyncRunSummary } from "./sync";
import type { CurrencyCode } from "./currencies";

export interface SourceHomeCurrencyResponse {
  currency: CurrencyCode | null;
  baseCurrency: CurrencyCode;
  revision: number;
  detected?: boolean;
}

export interface SourceHomeCurrencyUpdateInput {
  currency: CurrencyCode;
  revision: number;
  confirmMismatch?: boolean;
}

export interface DataSourceListTable {
  name: string;
  alias?: string | null;
  params?: Array<{
    name: string;
    alias?: string | null;
    type: string;
    sourceRef?: string | null;
    isKey?: boolean | null;
  }>;
  virtualParamIds?: string[];
  lastSync?: string | null;
  initiallySynced: boolean;
  progressiveSyncField?: string | null;
}

interface DataSourceListCommon {
  id: string;
  name: string;
  typeOfOrigin: TypeOfOrigin;
  companyId?: string | null;
  createdAt?: string | null;
  status?: DataSourceStatus | null;
  syncMode?: SyncMode | null;
  automaticSyncMode?: AutomaticSyncMode | null;
  tables: DataSourceListTable[] | null;
}

export interface DataSourceDetailResponse extends DataSourceListCommon {
  endpointUrl: string;
  auth?: unknown;
}

export interface ManagedDataSourceListItem extends DataSourceDetailResponse {
  sync: SyncRunSummary | null;
}

export interface ReducedDataSourceListItem extends DataSourceListCommon {
  endpointUrl: "";
  auth: Record<string, never>;
  sync: SyncRunSummary | null;
}

export type DataSourceListItem = ManagedDataSourceListItem | ReducedDataSourceListItem;
