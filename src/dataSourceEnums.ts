export enum DataSourceStatusEnum {
  inactive = 0,
  active = 1,
  syncing = 2,
  error = 3,
  incomplete = 4,
  unknown = 5,
}

export type DataSourceStatus = keyof typeof DataSourceStatusEnum;

export enum SyncModeEnum {
  inactive = 0,
  manual = 1,
  automatic = 2,
}

export type SyncMode = keyof typeof SyncModeEnum;

export enum AutomaticSyncModeEnum {
  daily = 0,
  weekly = 1,
  monthly = 2,
}

export type AutomaticSyncMode = keyof typeof AutomaticSyncModeEnum;

export enum TypeOfOriginEnum {
  quickbooks_desktop = 0,
}

export type TypeOfOrigin = keyof typeof TypeOfOriginEnum;
