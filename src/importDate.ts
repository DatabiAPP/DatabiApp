export interface IImportDateFilter {
  date: string;
  timeZone: string;
}

export interface IImportDateRowMetadata {
  importedAt: string | null;
}

declare module '@ikxvxn/databi-sharedtypes-base' {
  interface ITableDataRequest {
    importDate?: IImportDateFilter;
  }
}
