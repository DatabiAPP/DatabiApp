import { Document } from 'mongoose';
export declare enum DataSourceStatusEnum {
    inactive = 0,
    active = 1,
    syncing = 2,
    error = 3,
    incomplete = 4,
    unknown = 5
}
export type DataSourceStatus = keyof typeof DataSourceStatusEnum;
export declare enum TypeOfOriginEnum {
    quickbooks_desktop = 0
}
export type TypeOfOrigin = keyof typeof TypeOfOriginEnum;
export interface ExternalDbShared {
    name: string;
    typeOfOrigin: TypeOfOrigin;
    endpointUrl: string;
    auth: any;
    tables: ITable[];
    status?: DataSourceStatus;
    createdAt?: Date | string;
}
export interface IParam {
    name: string;
    alias?: string;
    type: string;
    sourceRef?: string;
    isKey?: boolean;
}
export interface ITable {
    name: string;
    alias?: string;
    params?: IParam[];
    lastSync?: Date | string;
    initiallySynced: boolean;
    progressiveSyncField?: string;
}
export interface IExternalDb extends ExternalDbShared, Document {
}
export interface IExternalDbClient extends ExternalDbShared {
    id: string;
}
