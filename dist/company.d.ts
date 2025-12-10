import { Types, Document } from 'mongoose';
export interface IPermission {
    name: string;
}
export interface IRole {
    _id: Types.ObjectId;
    name: string;
    permissions: IPermission[];
}
export interface IRecipe {
    name: string;
    description?: string;
    queryTemplate: Record<string, any> | any;
}
export interface IBusiness {
    _id: Types.ObjectId;
    name: string;
    roles: IRole[];
    accessibleTables: Types.ObjectId[];
    recipes: IRecipe[];
    createdAt: Date;
}
export interface ICompany extends Document {
    _id: Types.ObjectId;
    name: string;
    businesses: IBusiness[];
    externalDbs: Types.ObjectId[];
    createdAt: Date;
}
