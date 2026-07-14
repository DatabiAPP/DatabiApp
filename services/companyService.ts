import { Company } from '../models/companyModel.js';
import { getExternalDbStatusText } from '../utils/externalDbStatusUtils.js';
import { type ICompany, type IBusiness } from '@ikxvxn/databi-sharedtypes';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';
import { Types, type FilterQuery, type UpdateQuery } from 'mongoose';
import { defaultTenantDbName } from '../utils/tenantConnection.js';

// Payload type aliases
export type CompanyPayload = Partial<ICompany>;
export type BusinessPayload = Partial<IBusiness>;

// Utilidades
const oid = (id: string) => new Types.ObjectId(id);
const t = getServerTexts();

async function ensureCompanyExists(companyId: string) {
  const exists = await Company.exists({ _id: oid(companyId) });
  assertOrThrow(exists, 404, t.ERR_COMPANY_NOT_FOUND);
}

async function atomicBusinessUpdate(
  companyId: string,
  filter: FilterQuery<ICompany>,
  update: UpdateQuery<ICompany>
) {
  const updated = await Company.findOneAndUpdate({ _id: oid(companyId), ...filter }, update, {
    new: true,
  }).exec();

  if (updated) return updated;

  await ensureCompanyExists(companyId);
  assertOrThrow(false, 404, t.ERR_BUSINESS_NOT_FOUND);
}

// CRUD Company --------------------------------------------------
export const getCompanyById = async (id: string) => {
  const company = await Company.findById(id).populate('externalDbs').exec();
  assertOrThrow(company, 404, t.ERR_COMPANY_NOT_FOUND);
  const externalDbs = (company.externalDbs || []).map((db: any) => ({
    ...db.toObject(),
    status: getExternalDbStatusText(db),
  }));
  return {
    ...company.toObject(),
    externalDbs,
  };
};

export const getExternalDbsByCompanyId = async (companyId: string) => {
  const company = await Company.findById(companyId).populate('externalDbs').exec();
  assertOrThrow(company, 404, t.ERR_COMPANY_NOT_FOUND);
  return (company.externalDbs || []).map((db: any) => ({
    ...db.toJSON(),
    status: getExternalDbStatusText(db),
  }));
};

export const createCompany = async (payload: CompanyPayload) => {
  const company = new Company(payload);
  // Mongoose genera el _id al instanciar, antes de guardar.
  // Lo usamos para reservar el nombre de la BD de datos del tenant.
  (company as any).dataDbName = defaultTenantDbName(String(company._id));
  return await company.save();
};

export const updateCompany = async (id: string, updates: CompanyPayload) => {
  const updated = await Company.findByIdAndUpdate(id, updates, {
    new: true,
    runValidators: true,
  }).exec();

  assertOrThrow(updated, 404, t.ERR_COMPANY_NOT_FOUND);
  return updated;
};

export const deleteCompany = async (id: string) => {
  const deleted = await Company.findByIdAndDelete(id).exec();
  assertOrThrow(deleted, 404, t.ERR_COMPANY_NOT_FOUND);
  return deleted;
};

export const getCompaniesByIds = async (ids: string[]) => {
  if (!ids.length) return [];
  return await Company.find({ _id: { $in: ids.map(oid) } }).exec();
};

export const getBusinessesByCompanyId = async (companyId: string) => {
  const company = await Company.findById(oid(companyId)).select('businesses').lean().exec();
  assertOrThrow(company, 404, t.ERR_COMPANY_NOT_FOUND);
  return company.businesses ?? [];
};

// Business ops --------------------------------------------------
export const addBusinessToCompany = async (companyId: string, newBusiness: IBusiness) => {
  return atomicBusinessUpdate(
    companyId,
    { 'businesses.name': { $ne: newBusiness.name } },
    { $push: { businesses: newBusiness } }
  );
};

export const updateBusinessInCompany = async (
  companyId: string,
  businessId: string,
  updates: BusinessPayload
) => {
  const set: Record<string, unknown> = {};

  for (const [key, val] of Object.entries(updates)) {
    if (key !== 'name') set[`businesses.$.${key}`] = val;
  }

  return atomicBusinessUpdate(companyId, { 'businesses._id': oid(businessId) }, { $set: set });
};

export const removeBusinessFromCompany = async (companyId: string, businessId: string) => {
  return atomicBusinessUpdate(
    companyId,
    { 'businesses._id': oid(businessId) },
    { $pull: { businesses: { _id: oid(businessId) } } }
  );
};
