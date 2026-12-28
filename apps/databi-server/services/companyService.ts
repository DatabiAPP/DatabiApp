import { randomUUID } from 'node:crypto';
import { Company } from '../models/companyModel.js';
import { User } from '../models/userModel.js';
import { isDeepStrictEqual } from 'node:util';
import {
  AuthorizationAssignment,
  AuthorizationAssignmentAudit,
  AuthorizationRole,
} from '../models/authorizationModels.js';
import { getExternalDbStatusText } from '../utils/externalDbStatusUtils.js';
import {
  type CompanyBusinessProfileInput,
  type CompanyProfileInput,
  type CompanyProfileResponse,
  type CompanySummary,
  CompanyTypeEnum,
  type ICompany,
  type IBusiness,
  type DataSourceListItem,
  type ManagedDataSourceListItem,
  type ReducedDataSourceListItem,
} from '@ikxvxn/databi-sharedtypes';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';
import mongoose, { Types, type ClientSession, type FilterQuery, type UpdateQuery } from 'mongoose';
import { defaultTenantDbName } from '../utils/tenantConnection.js';
import * as authorizationService from './authorizationService.js';
import ExternalDb from '../models/externalDbModel.js';
import { getLatestSyncSummary } from './syncRunService.js';
import { serializeExternalDb } from '../utils/externalDbResponse.js';
import { companyAssignmentLog, recordCommittedCompanyLog, runWithCompanyLogs } from './logService.js';
import { bumpOrganizationAuthzRevision } from '../utils/authzRevisionHeader.js';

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
export const getCompanyById = async (id: string): Promise<CompanyProfileResponse> => {
  const company = await Company.findById(id)
    .select(
      'name businesses._id businesses.name businesses.companyType businesses.phone businesses.idNumber businesses.economicActivity businesses.geo'
    )
    .exec();
  assertOrThrow(company, 404, t.ERR_COMPANY_NOT_FOUND);
  // Keep the existing transform and serialize embedded IDs as strings before returning the DTO.
  return company.toJSON<CompanyProfileResponse>({ flattenObjectIds: true });
};

type SourceListDocument = Parameters<typeof getExternalDbStatusText>[0] &
  Pick<mongoose.Document, 'toJSON'>;
export const getExternalDbsByCompanyId = async (
  companyId: string
): Promise<ManagedDataSourceListItem[]> => {
  const company = await Company.findById(companyId)
    .populate<{ externalDbs: SourceListDocument[] }>('externalDbs')
    .exec();
  assertOrThrow(company, 404, t.ERR_COMPANY_NOT_FOUND);
  return Promise.all(
    (company.externalDbs || []).map(async db => ({
      ...serializeExternalDb(db),
      status: getExternalDbStatusText(db),
      sync: await getLatestSyncSummary(String(db._id), companyId),
    }))
  );
};

export async function getExternalDbSourcesForCompany(
  companyId: string, userId: string
): Promise<DataSourceListItem[]> {
  const canManageSources = await authorizationService.hasCompanyPermission(
    userId,
    companyId,
    'data_source',
    'read'
  );
  if (canManageSources) return getExternalDbsByCompanyId(companyId);

  const sources = await ExternalDb.find({ companyId }).select('-endpointUrl -auth').exec();
  return Promise.all(
    sources.map(async (source): Promise<ReducedDataSourceListItem> =>
      ({
        ...serializeExternalDb(source),
        endpointUrl: '',
        auth: {},
        sync: await getLatestSyncSummary(String(source._id), companyId),
      })
    )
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
  lang?: string,
  activeCompanyId?: string
) {
  await authorizationService.requireCanCreateCompany(userId, lang, activeCompanyId);
  const organizationId = await authorizationService.resolveOrCreateActorOrganization(
    userId,
    payload.name,
    activeCompanyId
  );
  let created: Awaited<ReturnType<typeof createCompany>> | undefined;
  await runWithCompanyLogs(async (session, addEvent) => {
    created = await createCompany({
      organizationId: oid(organizationId),
      name: payload.name,
      businesses: [createBusinessRecord(payload.business)],
    } as CompanyPayload, session);
    created.set(
      'businesses.0.companyType',
      CompanyTypeEnum[payload.business.companyType]
    );
    await created.save({ session });
    await authorizationService.assignInitialCompanyAdmin(
      userId,
      String(created._id),
      lang,
      session,
      addEvent
    );
    await bumpOrganizationAuthzRevision(organizationId, session);
    addEvent({
      companyId: String(created._id),
      category: 'companies',
      actionCode: 'company.created',
      result: 'success',
      actor: { type: 'user', id: userId },
      entity: { type: 'company_profile', id: String(created._id), label: created.name },
      changes: [
        { id: 'name', field: 'name', after: created.name },
        { id: 'economicActivity', field: 'economicActivity', after: payload.business.economicActivity },
      ],
    });
  });
  assertOrThrow(created, 500, getServerTexts(lang).AUTH_REGISTER_FAILED);
  return created;
}

export async function updateCompanyProfile(
  companyId: string,
  payload: CompanyProfileInput,
  actorId: string,
  lang?: string
) {
  const t = getServerTexts(lang);
  await runWithCompanyLogs(async (session, addEvent) => {
    const company = await Company.findById(companyId).session(session).exec();
    assertOrThrow(company, 404, t.ERR_COMPANY_NOT_FOUND);
    assertOrThrow(
      !company.businesses.some(
        (business, index) => index > 0 && business.name === payload.business.name
      ),
      409,
      t.ERR_DUPLICATE_ENTITY
    );
    const previous = company.toObject();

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
    company.set('businesses.0.companyType', CompanyTypeEnum[payload.business.companyType]);
    const current = company.toObject();
    const beforeBusiness = previous.businesses[0];
    const afterBusiness = current.businesses[0];
    const changes = [
      { id: 'name', field: 'name', before: previous.name, after: current.name },
      { id: 'business.name', field: 'name', label: 'businessName', before: beforeBusiness?.name, after: afterBusiness?.name },
      { id: 'companyType', field: 'companyType', before: beforeBusiness?.companyType, after: afterBusiness?.companyType },
      { id: 'economicActivity', field: 'economicActivity', before: beforeBusiness?.economicActivity, after: afterBusiness?.economicActivity },
      ...(['phone', 'idNumber', 'geo'] as const)
        .filter(field => !isDeepStrictEqual(beforeBusiness?.[field], afterBusiness?.[field]))
        .map(field => ({ id: field, field, after: true })),
    ].filter(change => !('before' in change) || !isDeepStrictEqual(change.before, change.after));
    await company.save({ session });
    if (changes.length) addEvent({
      companyId,
      category: 'companies',
      actionCode: 'company.updated',
      result: 'success',
      actor: { type: 'user', id: actorId },
      entity: { type: 'company_profile', id: companyId, label: current.name },
      changes,
    });
  });
  return getCompanyById(companyId);
}

export const updateCompany = async (id: string, updates: CompanyPayload, actorId: string) => {
  let updated: ICompany | null = null;
  await runWithCompanyLogs(async (session, addEvent) => {
    const current = await Company.findById(id).session(session).exec();
    assertOrThrow(current, 404, t.ERR_COMPANY_NOT_FOUND);
    updated = await Company.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
      session,
    }).exec();
    assertOrThrow(updated, 404, t.ERR_COMPANY_NOT_FOUND);
    if (current.name !== updated.name) addEvent({
      companyId: id,
      category: 'companies',
      actionCode: 'company.updated',
      result: 'success',
      actor: { type: 'user', id: actorId },
      entity: { type: 'company_profile', id, label: updated.name },
      changes: [{ id: 'name', field: 'name', before: current.name, after: updated.name }],
    });
  });

  assertOrThrow(updated, 404, t.ERR_COMPANY_NOT_FOUND);
  return updated;
};

export const deleteCompany = async (id: string, actorId: string, lang?: string) => {
  let deleted: ICompany | null = null;
  await runWithCompanyLogs(async (session, addEvent) => {
    const company = await Company.findById(id).session(session).exec();
    assertOrThrow(company, 404, getServerTexts(lang).ERR_COMPANY_NOT_FOUND);
    const orgId = (company as unknown as { organizationId?: Types.ObjectId }).organizationId;
    const siblingCompanies = orgId
      ? await Company.find({ organizationId: orgId, _id: { $ne: company._id } })
          .select('_id dataDbName')
          .session(session)
          .lean<{ _id: Types.ObjectId; dataDbName?: string }[]>()
          .exec()
      : [];
    const assignments = await AuthorizationAssignment.find({ companyId: id }).session(session).lean().exec();
    if (assignments.length > 0) {
      const targetUsers = await User.find({ _id: { $in: assignments.map(a => a.userId) } })
        .select('name email')
        .session(session)
        .lean<{ _id: Types.ObjectId; name?: string; email?: string }[]>()
        .exec();
      const targetLabels = new Map(
        targetUsers.map(u => [String(u._id), u.name?.trim() || u.email?.trim()])
      );
      await AuthorizationAssignmentAudit.create(assignments.map(assignment => ({
        actorId,
        targetUserId: assignment.userId,
        companyId: id,
        action: 'revoke' as const,
        oldRoleKey: assignment.roleKey,
      })), { session });
      for (const assignment of assignments) {
        addEvent(companyAssignmentLog({
          actorId,
          targetUserId: String(assignment.userId),
          targetUserLabel: targetLabels.get(String(assignment.userId)),
          companyId: id,
          dataDbName: company.dataDbName || defaultTenantDbName(id),
          action: 'revoke',
          oldRoleKey: assignment.roleKey,
        }));
      }
      if (orgId) {
        await authorizationService.ensureUsersOrganizationIfExclusive(
          assignments.map(a => a.userId),
          String(orgId),
          [company._id as Types.ObjectId, ...siblingCompanies.map(c => c._id)],
          session
        );
      }
      await AuthorizationAssignment.deleteMany({ companyId: id }, { session }).exec();
    }
    if (orgId) {
      await bumpOrganizationAuthzRevision(orgId, session);
    }
    // Only delete legacy company-tied roles that do not belong to an Organization.
    await AuthorizationRole.deleteMany({ companyId: id, organizationId: { $exists: false } }, { session }).exec();
    deleted = await Company.findByIdAndDelete(id, { session }).exec();
    assertOrThrow(deleted, 404, getServerTexts(lang).ERR_COMPANY_NOT_FOUND);
    const deleteEventId = randomUUID();
    const deleteEventBase = {
      eventId: deleteEventId,
      category: 'companies' as const,
      actionCode: 'company.deleted' as const,
      result: 'success' as const,
      actor: { type: 'user' as const, id: actorId },
      entity: { type: 'company_profile', id, label: deleted.name },
      changes: [{ id: 'name', field: 'name', before: deleted.name }],
    };
    addEvent({
      ...deleteEventBase,
      companyId: id,
      dataDbName: company.dataDbName || defaultTenantDbName(id),
    });
    for (const sibling of siblingCompanies) {
      const siblingId = String(sibling._id);
      addEvent({
        ...deleteEventBase,
        companyId: siblingId,
        dataDbName: sibling.dataDbName || defaultTenantDbName(siblingId),
      });
    }
  });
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

type StoredBusinessForList = Omit<IBusiness, 'recipes'> & {
  recipes?: Array<{ _id?: Types.ObjectId; name: string; description?: string; queryTemplate: unknown }> | null;
};

export const getBusinessesByCompanyId = async (companyId: string) => {
  const company = await Company.findById(oid(companyId))
    .select('businesses')
    .lean<{ businesses?: StoredBusinessForList[] | null } | null>()
    .exec();
  assertOrThrow(company, 404, t.ERR_COMPANY_NOT_FOUND);
  return (company.businesses ?? []).map(business => ({
    ...business,
    _id: business._id == null ? business._id : String(business._id),
    createdAt: business.createdAt instanceof Date ? business.createdAt.toJSON() : business.createdAt,
    roles: business.roles == null ? business.roles : business.roles.map(role => role == null ? role : ({
      ...role,
      _id: role._id == null ? role._id : String(role._id),
    })),
    recipes: business.recipes == null ? business.recipes : business.recipes.map(recipe => recipe == null ? recipe : ({
      ...recipe,
      ...(recipe._id != null && { _id: String(recipe._id) }),
    })),
    accessibleTables: business.accessibleTables == null
      ? business.accessibleTables
      : business.accessibleTables.map(id => id == null ? id : String(id)),
  }));
};

// Business ops --------------------------------------------------
export const addBusinessToCompany = async (companyId: string, newBusiness: IBusiness) => {
  return atomicBusinessUpdate(
    companyId,
    { 'businesses.name': { $ne: newBusiness.name } },
    { $push: { businesses: newBusiness } }
  );
};

export async function createBusinessInCompany(companyId: string, name: string, actorId: string) {
  const business: IBusiness = {
    _id: new Types.ObjectId(),
    name,
    roles: [],
    accessibleTables: [],
    recipes: [],
    createdAt: new Date(),
  };
  const updated = await addBusinessToCompany(companyId, business);
  await recordCommittedCompanyLog({
    companyId,
    category: 'companies',
    actionCode: 'company_business.created',
    result: 'success',
    actor: { type: 'user', id: actorId },
    entity: { type: 'company_business', id: String(business._id) },
    changes: [{ id: 'business', field: 'business', after: true }],
  });
  return updated;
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

export const removeBusinessFromCompany = async (companyId: string, businessId: string, actorId: string) => {
  const updated = await atomicBusinessUpdate(
    companyId,
    { 'businesses._id': oid(businessId) },
    { $pull: { businesses: { _id: oid(businessId) } } }
  );
  await recordCommittedCompanyLog({
    companyId,
    category: 'companies',
    actionCode: 'company_business.deleted',
    result: 'success',
    actor: { type: 'user', id: actorId },
    entity: { type: 'company_business', id: businessId },
    changes: [{ id: 'business', field: 'business', before: true }],
  });
  return updated;
};
