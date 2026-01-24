import { TypeOfOriginEnum, IParam } from './externalDb';
export interface ITablexParamsSuggestions {
    table: string;
    alias: string;
    fields: IParam[];
    progressiveSyncField: string;
}
export declare const defaultTablesByExternalDb: Record<TypeOfOriginEnum, ITablexParamsSuggestions[]>;
