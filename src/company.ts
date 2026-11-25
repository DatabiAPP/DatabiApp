import { Types, Document } from 'mongoose';
import type { IGeoRef } from './geographic';

export enum CompanyTypeEnum {
  fisica = 0,
  juridica = 1,
}

export type CompanyType = keyof typeof CompanyTypeEnum;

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
  companyType?: CompanyType;
  economicActivity?: string;
  phone?: string;
  idNumber?: string;
  geo?: IGeoRef;
  roles: IRole[];
  accessibleTables: Types.ObjectId[]; // referencias a ExternalDb
  recipes: IRecipe[];
  createdAt: Date;
}

export interface CompanySummary {
  id: string;
  name: string;
}

export interface CompanyBusinessProfileInput {
  name: string;
  companyType: CompanyType;
  phone: string;
  idNumber: string;
  economicActivity: string;
  geo: IGeoRef;
}

export interface CompanyProfileInput {
  name: string;
  business: CompanyBusinessProfileInput;
}

export interface ICompany extends Document {
  _id: Types.ObjectId;
  name: string;
  businesses: IBusiness[];
  externalDbs: Types.ObjectId[];
  dataDbName?: string;
  createdAt: Date;
}