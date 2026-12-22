export interface CustomerFamilyNode {
  key: string;
  name: string;
}

export interface CustomerFamilyFields {
  customerFamilyPath?: CustomerFamilyNode[];
  customerFamilyGrouped?: boolean;
}

declare module '@ikxvxn/databi-sharedtypes-base' {
  interface ITableDataRequest {
    customerTree?: boolean;
  }
}
