import { Company } from '../models/companyModel.js';
import {
  AuthorizationAssignment,
  AuthorizationAssignmentAudit,
} from '../models/authorizationModels.js';
import { getExternalDbStatusText } from '../utils/externalDbStatusUtils.js';
import {
  type CompanyBusinessProfileInput,
  type CompanyProfileInput,
  type CompanySummary,
  CompanyTypeEnum,
  type ICompany,
  type IBusiness,
  type IExternalDbClient,
} from '@ikxvxn/databi-sharedtypes';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';
import mongoose, { Types, type ClientSession, type FilterQuery, type UpdateQuery } from 'mongoose';
import { defaultTenantDbName } from '../utils/tenantConnection.js';
import * as authorizationService from './authorizationService.js';
import ExternalDb from '../models/externalDbModel.js';

// Payload type aliases
export type CompanyPayload = Partial<ICompany>;
export type BusinessPayload = Partial<IBusiness>;

function createBusinessRecord(profile: CompanyBusinessProfileInput): IBusiness {
  return {
    _id: new Types.ObjectId(),
    name: profile.name,
    phone: profile.phone,
    idNumber: profile.idNumber,
    economicActivity: profile.economicActivity,
    geo: profile.geo,
    roles: [],
    accessibleTables: [],
    recipes: [],
    createdAt: new Date(),
  };
}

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
  const company = await Company.findById(id)
    .select(
      'name businesses._id businesses.name businesses.companyType businesses.phone businesses.idNumber businesses.economicActivity businesses.geo'
    )
    .exec();
  assertOrThrow(company, 404, t.ERR_COMPANY_NOT_FOUND);
  return company;
};

export const getExternalDbsByCompanyId = async (companyId: string) => {
  const company = await Company.findById(companyId).populate('externalDbs').exec();
  assertOrThrow(company, 404, t.ERR_COMPANY_NOT_FOUND);
  return (company.externalDbs || []).map((db: any) => ({
    ...db.toJSON(),
    status: getExternalDbStatusText(db),
  }));
};

export async function getExternalDbSourcesForCompany(companyId: string, userId: string) {
  const canManageSources = await authorizationService.hasCompanyPermission(
    userId,
    companyId,
    'data_source',
    'read'
  );
  if (canManageSources) return getExternalDbsByCompanyId(companyId);

  const sources = await ExternalDb.find({ companyId }).select('-endpointUrl -auth').exec();
  return sources.map(
    source =>
      ({
        ...source.toJSON(),
        endpointUrl: '',
        auth: {},
      }) satisfies IExternalDbClient
  );
}

export const createCompany = async (payload: CompanyPayload, session?: ClientSession) => {
  const company = new Company(payload);
  // Mongoose genera el _id al instanciar, antes de guardar.
  // Lo usamos para reservar el nombre de la BD de datos del tenant.
  (company as any).dataDbName = defaultTenantDbName(String(company._id));
  return await company.save({ session });
};

export async function createCompanyForOperator(
  payload: CompanyProfileInput,
  userId: string,
  lang?: string
) {
  await authorizationService.requirePlatformCapability(userId, 'companies:create', lang);
  const session = await mongoose.startSession();
  let created: Awaited<ReturnType<typeof createCompany>> | undefined;
  try {
    await session.withTransaction(async () => {
      created = await createCompany({
        name: payload.name,
        businesses: [createBusinessRecord(payload.business)],
      }, session);
      created.set(
        'businesses.0.companyType',
        CompanyTypeEnum[payload.business.companyType]
      );
      await created.save({ session });
      await authorizationService.assignInitialCompanyAdmin(
        userId,
        String(created._id),
        lang,
        session
      );
    });
  } finally {
    await session.endSession();
  }
  assertOrThrow(created, 500, getServerTexts(lang).AUTH_REGISTER_FAILED);
  return created;
}

export async function updateCompanyProfile(
  companyId: string,
  payload: CompanyProfileInput,
  lang?: string
) {
  const t = getServerTexts(lang);
  const company = await Company.findById(companyId).exec();
  assertOrThrow(company, 404, t.ERR_COMPANY_NOT_FOUND);
  assertOrThrow(
    !company.businesses.some(
      (business, index) => index > 0 && business.name === payload.business.name
    ),
    409,
    t.ERR_DUPLICATE_ENTITY
  );

  company.name = payload.name;
  if (company.businesses.length === 0) {
    company.businesses.push(createBusinessRecord(payload.business));
  } else {
    company.set('businesses.0.name', payload.business.name);
    company.set('businesses.0.phone', payload.business.phone);
    company.set('businesses.0.idNumber', payload.business.idNumber);
    company.set('businesses.0.economicActivity', payload.business.economicActivity);
    company.set('businesses.0.geo', payload.business.geo);
  }
  company.set(
    'businesses.0.companyType',
    CompanyTypeEnum[payload.business.companyType]
  );
  await company.save();
  return getCompanyById(companyId);
}

export const updateCompany = async (id: string, updates: CompanyPayload) => {
  const updated = await Company.findByIdAndUpdate(id, updates, {
    new: true,
    runValidators: true,
  }).exec();

  assertOrThrow(updated, 404, t.ERR_COMPANY_NOT_FOUND);
  return updated;
};

export const deleteCompany = async (id: string, actorId: string, lang?: string) => {
  const session = await mongoose.startSession();
  let deleted: ICompany | null = null;
  try {
    await session.withTransaction(async () => {
      const company = await Company.findById(id).session(session).exec();
      assertOrThrow(company, 404, getServerTexts(lang).ERR_COMPANY_NOT_FOUND);
      const assignments = await AuthorizationAssignment.find({ companyId: id }).session(session).lean().exec();
      if (assignments.length > 0) {
        await AuthorizationAssignmentAudit.create(
          assignments.map(assignment => ({
            actorId,
            targetUserId: assignment.userId,
            companyId: id,
            action: 'revoke' as const,
            oldRoleKey: assignment.roleKey,
          })),
          { session }
        );
        await AuthorizationAssignment.deleteMany({ companyId: id }, { session }).exec();
      }
      deleted = await Company.findByIdAndDelete(id, { session }).exec();
      assertOrThrow(deleted, 404, getServerTexts(lang).ERR_COMPANY_NOT_FOUND);
    });
  } finally {
    await session.endSession();
  }
  return deleted;
};

export const getCompaniesByIds = async (ids: string[]): Promise<CompanySummary[]> => {
  if (!ids.length) return [];
  const companies = await Company.find({ _id: { $in: ids.map(oid) } })
    .select('name')
    .lean()
    .exec();
  return companies.map(company => ({ id: String(company._id), name: company.name }));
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

export async function createBusinessInCompany(companyId: string, name: string) {
  const business: IBusiness = {
    _id: new Types.ObjectId(),
    name,
    roles: [],
    accessibleTables: [],
    recipes: [],
    createdAt: new Date(),
  };
  return addBusinessToCompany(companyId, business);
}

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
