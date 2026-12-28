import { randomUUID } from 'node:crypto';
import {
  LOG_CATEGORY_PERMISSION,
  type AccountCapabilitiesResponse,
  type AccountMembershipSummary,
  type CompanyPermissionsResponse,
} from '@ikxvxn/databi-sharedtypes';
import mongoose, { Types, type ClientSession } from 'mongoose';
import {
  AuthorizationAssignment,
  AuthorizationAssignmentAudit,
  AuthorizationPolicy,
  AuthorizationRole,
  type AuthorizationGrantRecord,
  type AuthorizationPolicyRevisionRecord,
  type IAuthorizationRole,
} from '../models/authorizationModels.js';
import { Company } from '../models/companyModel.js';
import { Organization } from '../models/organizationModel.js';
import { PendingCompanyInvitation } from '../models/pendingCompanyInvitationModel.js';
import { User } from '../models/userModel.js';
import { UserViewPreference } from '../models/userViewPreferenceModel.js';
import * as userService from './userService.js';
import {
  companyAssignmentLog,
  recordCommittedCompanyLog,
  runWithCompanyLogs,
  type AddCompanyLog,
  type CompanyLogInput,
} from './logService.js';
import { bumpOrganizationAuthzRevision, formatAuthzRevision } from '../utils/authzRevisionHeader.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';

export const AUTHORIZATION_CATALOG = {
  report: ['read', 'run', 'export'],
  report_template: ['read', 'create', 'update', 'delete'],
  report_snapshot: ['read', 'create', 'download', 'delete'],
  data_viewer: ['read', 'download', 'update'],
  virtual_parameter: ['read', 'create', 'update', 'delete'],
  data_source: ['read', 'create', 'update', 'delete', 'sync'],
  company_settings: ['read', 'update', 'delete', 'manage'],
  company_membership: ['read', 'create', 'update', 'delete', 'assign', 'manage'],
  organization: ['create_company', 'manage_roles', 'manage_users', 'manage_other_companies'],
  log: [
    ...Object.values(LOG_CATEGORY_PERMISSION),
    'read_detail',
    'read_traces',
    'read_resource_names',
    'read_retention',
    'configure_retention',
    'restore',
  ],
} as const;

export type AuthorizationResource = keyof typeof AUTHORIZATION_CATALOG;
export type AuthorizationAction = (typeof AUTHORIZATION_CATALOG)[AuthorizationResource][number];
export type OrganizationAction = (typeof AUTHORIZATION_CATALOG.organization)[number];
type CatalogPermission = {
  [Resource in AuthorizationResource]: {
    resource: Resource;
    action: (typeof AUTHORIZATION_CATALOG)[Resource][number];
  };
}[AuthorizationResource];

const INITIAL_ROLES = [
  { key: 'admin', name: 'Administrador', hierarchyLevel: 4 },
  { key: 'client', name: 'Empresario', hierarchyLevel: 3 },
  { key: 'employee', name: 'Empleado', hierarchyLevel: 2 },
  { key: 'analyst', name: 'Analista', hierarchyLevel: 1 },
] as const;

const grant = (
  roleKey: string,
  resourceKey: AuthorizationResource,
  actionKey: AuthorizationAction
): AuthorizationGrantRecord => ({ roleKey, resourceKey, actionKey });

const all = (role: string, resource: AuthorizationResource) =>
  AUTHORIZATION_CATALOG[resource].map(action => grant(role, resource, action));
const readRunExport = (role: string, resource: 'report') =>
  ['read', 'run', 'export'].map(action => grant(role, resource, action as AuthorizationAction));
const allTemplates = (role: string) => [
  ...all(role, 'report_template'),
  ...all(role, 'report_snapshot'),
  ...all(role, 'data_viewer'),
];
const readOnlyGrants = (role: string) =>
  (Object.keys(AUTHORIZATION_CATALOG) as AuthorizationResource[])
    .filter(
      resource =>
        resource !== 'company_settings' &&
        resource !== 'organization' &&
        (AUTHORIZATION_CATALOG[resource] as readonly string[]).includes('read')
    )
    .map(resource => grant(role, resource, 'read'));

// Administrador (`key: 'admin'`) is immutable/read-only (F3=A): always holds all standard
// company permissions plus create_company, manage_roles, and manage_users.
// `organization:manage_other_companies` stays implicitly with Organization.ownerUserId and
// may be explicitly granted to editable roles (base or custom).
const ADMIN_FIXED_GRANTS: AuthorizationGrantRecord[] = [
  ...all('admin', 'report'),
  ...all('admin', 'report_template'),
  ...all('admin', 'report_snapshot'),
  ...all('admin', 'data_viewer'),
  ...all('admin', 'virtual_parameter'),
  ...all('admin', 'data_source'),
  ...all('admin', 'company_settings'),
  ...all('admin', 'company_membership'),
  ...all('admin', 'log'),
  grant('admin', 'organization', 'create_company'),
  grant('admin', 'organization', 'manage_roles'),
  grant('admin', 'organization', 'manage_users'),
];

const ALL_CATALOG_PERMISSION_PAIRS: PermissionPair[] = (
  Object.entries(AUTHORIZATION_CATALOG) as [AuthorizationResource, readonly AuthorizationAction[]][]
).flatMap(([resourceKey, actions]) =>
  actions.map(actionKey => ({ resourceKey, actionKey }))
);

const INITIAL_GRANTS: AuthorizationGrantRecord[] = [
  ...ADMIN_FIXED_GRANTS,
  ...readRunExport('client', 'report'),
  ...allTemplates('client'),
  grant('client', 'virtual_parameter', 'read'),
  grant('client', 'virtual_parameter', 'create'),
  ...all('client', 'data_source'),
  grant('client', 'company_settings', 'read'),
  grant('client', 'company_settings', 'update'),
  grant('client', 'company_membership', 'read'),
  grant('client', 'company_membership', 'update'),
  ...readRunExport('employee', 'report'),
  ...allTemplates('employee'),
  grant('employee', 'company_settings', 'read'),
  ...readOnlyGrants('analyst'),
  grant('analyst', 'report', 'run'),
];

type PermissionPair = { resourceKey: string; actionKey: string };
const permissionKey = ({ resourceKey, actionKey }: PermissionPair) => `${resourceKey}:${actionKey}`;
const ADMIN_FIXED_GRANT_KEYS = new Set(ADMIN_FIXED_GRANTS.map(permissionKey));

const MAX_POLICY_HISTORY = 50;

const baseRolesForOrganization = (organizationId: string) => ({
  active: true,
  organizationId,
  permissions: { $exists: false },
});

export const rolesForOrganization = (organizationId: string, companyId?: string) => ({
  active: true,
  $or: [
    { organizationId },
    ...(companyId ? [{ companyId, organizationId: { $exists: false } }] : []),
  ],
});

function isCatalogPermission(permission: {
  resource: string;
  action: string;
}): permission is CatalogPermission {
  if (!Object.prototype.hasOwnProperty.call(AUTHORIZATION_CATALOG, permission.resource)) {
    return false;
  }
  const actions =
    AUTHORIZATION_CATALOG[permission.resource as AuthorizationResource] as readonly string[];
  return actions.includes(permission.action);
}

/** Ensures `admin` always carries its exact immutable fixed grant set on read. */
function normalizePolicyGrants(
  grants: readonly AuthorizationGrantRecord[]
): AuthorizationGrantRecord[] {
  return [...ADMIN_FIXED_GRANTS, ...grants.filter(item => item.roleKey !== 'admin')];
}

function rolePermissions(
  role: Pick<IAuthorizationRole, 'permissions' | 'key'>,
  grants: readonly AuthorizationGrantRecord[]
): PermissionPair[] {
  if (role.key === 'admin') {
    return ADMIN_FIXED_GRANTS.map(({ resourceKey, actionKey }) => ({ resourceKey, actionKey }));
  }
  if (role.permissions !== undefined) {
    return role.permissions.filter(permission =>
      isCatalogPermission({ resource: permission.resourceKey, action: permission.actionKey })
    );
  }
  return grants.filter(item => item.roleKey === role.key);
}

function assertObjectId(value: string, lang?: string): asserts value is string {
  assertOrThrow(
    Types.ObjectId.isValid(value),
    400,
    getServerTexts(lang).AUTHORIZATION_INVALID_INPUT
  );
}

const authorizationSchemaPrepared = new Map<string, Promise<void>>();

async function ensureAuthorizationSchemaOnce(): Promise<void> {
  const database = mongoose.connection.name;
  let prep = authorizationSchemaPrepared.get(database);
  if (!prep) {
    prep = (async () => {
      try {
        await AuthorizationRole.collection.dropIndex('key_1');
      } catch {
        // Legacy global unique index already removed or never existed.
      }
      await Promise.all([
        AuthorizationRole.createIndexes().catch(() => undefined),
        AuthorizationPolicy.createIndexes().catch(() => undefined),
      ]);
      await Promise.all([
        AuthorizationRole.updateMany(
          { key: 'admin', name: 'Admin' },
          { $set: { name: 'Administrador' } }
        ).exec(),
        AuthorizationRole.updateMany(
          { key: 'client', name: 'Empresa' },
          { $set: { name: 'Empresario' } }
        ).exec(),
      ]);
    })();
    authorizationSchemaPrepared.set(database, prep);
  }

  try {
    await prep;
  } catch (error) {
    if (authorizationSchemaPrepared.get(database) === prep) {
      authorizationSchemaPrepared.delete(database);
    }
    throw error;
  }
}

export async function seedOrganizationRoles(
  organizationId: Types.ObjectId | string,
  session?: ClientSession
): Promise<void> {
  if (!session) {
    await ensureAuthorizationSchemaOnce();
  }
  const orgId =
    typeof organizationId === 'string' ? new Types.ObjectId(organizationId) : organizationId;
  const org = await Organization.findById(orgId)
    .select('rolesSeededAt')
    .session(session ?? null)
    .lean()
    .exec();
  if (org?.rolesSeededAt) return;

  for (const role of INITIAL_ROLES) {
    await AuthorizationRole.updateOne(
      { organizationId: orgId, key: role.key },
      {
        $setOnInsert: {
          organizationId: orgId,
          key: role.key,
          name: role.name,
          hierarchyLevel: role.hierarchyLevel,
          active: true,
        },
      },
      { upsert: true, session }
    ).exec();
  }
  await Organization.updateOne(
    { _id: orgId, rolesSeededAt: { $exists: false } },
    { $set: { rolesSeededAt: new Date() } },
    { session }
  ).exec();
}

async function ensureOrganizationPolicy(
  organizationId: string | Types.ObjectId,
  session?: ClientSession
) {
  const orgId =
    typeof organizationId === 'string' ? new Types.ObjectId(organizationId) : organizationId;
  const existing = await AuthorizationPolicy.findOne({ organizationId: orgId })
    .session(session ?? null)
    .lean()
    .exec();
  if (existing) {
    return { ...existing, grants: normalizePolicyGrants(existing.grants) };
  }
  const now = new Date();
  const initialRevision: AuthorizationPolicyRevisionRecord = {
    revision: 1,
    grants: INITIAL_GRANTS,
    actorId: 'system',
    createdAt: now,
  };
  const created = await AuthorizationPolicy.findOneAndUpdate(
    { organizationId: orgId },
    {
      $setOnInsert: {
        organizationId: orgId,
        revision: 1,
        grants: INITIAL_GRANTS,
        history: [initialRevision],
        updatedAt: now,
        updatedBy: 'system',
      },
    },
    { upsert: true, new: true, session }
  )
    .lean()
    .exec();
  assertOrThrow(created, 503, getServerTexts().AUTHORIZATION_POLICY_UNAVAILABLE);
  return { ...created, grants: normalizePolicyGrants(created.grants) };
}

export async function createOrganizationForAccount(name: string, ownerUserId: string) {
  await ensureAuthorizationSchemaOnce();
  const organization = await Organization.create({
    name: name.trim() || 'Compañía',
    ownerUserId: new Types.ObjectId(ownerUserId),
  });
  const orgId = organization._id as Types.ObjectId;
  await Promise.all([seedOrganizationRoles(orgId), ensureOrganizationPolicy(orgId)]);
  return organization;
}

export async function cleanupUnverifiedOrganization(organizationId: Types.ObjectId): Promise<void> {
  const [otherUser, otherCompany] = await Promise.all([
    User.exists({ organizationId }),
    Company.exists({ organizationId }),
  ]);
  if (otherUser || otherCompany) return;
  await Promise.all([
    AuthorizationRole.deleteMany({ organizationId }).exec(),
    AuthorizationPolicy.deleteOne({ organizationId }).exec(),
    Organization.deleteOne({ _id: organizationId }).exec(),
  ]);
}

export async function ensureCompanyOrganization(
  companyId: string,
  lang?: string
): Promise<{ organizationId: string; dataDbName?: string }> {
  assertObjectId(companyId, lang);
  await ensureAuthorizationSchemaOnce();
  const company = await Company.findById(companyId)
    .select('organizationId name dataDbName')
    .lean<{
      _id: Types.ObjectId;
      organizationId?: Types.ObjectId;
      name: string;
      dataDbName?: string;
    } | null>()
    .exec();
  assertOrThrow(company, 404, getServerTexts(lang).ERR_COMPANY_NOT_FOUND);
  if (company.organizationId) {
    await seedOrganizationRoles(company.organizationId);
    return { organizationId: String(company.organizationId), dataDbName: company.dataDbName };
  }

  const candidateOrg = await Organization.create({ name: company.name || 'Compañía' });
  const candidateOrgId = candidateOrg._id as Types.ObjectId;
  const claimed = await Company.findOneAndUpdate(
    { _id: companyId, organizationId: { $exists: false } },
    { $set: { organizationId: candidateOrgId } },
    { new: true }
  )
    .select('organizationId dataDbName')
    .lean<{ organizationId?: Types.ObjectId; dataDbName?: string } | null>()
    .exec();
  let organizationId: Types.ObjectId;
  if (claimed?.organizationId && String(claimed.organizationId) === String(candidateOrgId)) {
    organizationId = candidateOrgId;
  } else {
    await Organization.deleteOne({ _id: candidateOrgId }).exec();
    const fresh = await Company.findById(companyId)
      .select('organizationId')
      .lean<{ organizationId?: Types.ObjectId } | null>()
      .exec();
    organizationId = fresh?.organizationId ?? candidateOrgId;
  }
  await seedOrganizationRoles(organizationId);
  await ensureOrganizationPolicy(organizationId);
  return { organizationId: String(organizationId), dataDbName: company.dataDbName };
}

export async function resolveOrCreateActorOrganization(
  actorId: string,
  preferredName?: string,
  activeCompanyId?: string
): Promise<string> {
  assertObjectId(actorId);
  await ensureAuthorizationSchemaOnce();
  if (activeCompanyId && Types.ObjectId.isValid(activeCompanyId)) {
    const activeCompany = await Company.findById(activeCompanyId)
      .select('organizationId')
      .lean<{ organizationId?: Types.ObjectId } | null>()
      .exec();
    assertOrThrow(activeCompany?.organizationId, 403, getServerTexts().ERR_COMPANY_ACCESS_DENIED);
    const orgId = String(activeCompany.organizationId);
    const canCreateInOrg = await hasOrganizationPermission(actorId, orgId, 'create_company');
    assertOrThrow(canCreateInOrg, 403, getServerTexts().ERR_COMPANY_ACCESS_DENIED);
    await seedOrganizationRoles(orgId);
    return orgId;
  }
  const ownedOrg = await Organization.findOne({ ownerUserId: actorId })
    .select('_id')
    .lean()
    .exec();
  if (ownedOrg) {
    await seedOrganizationRoles(ownedOrg._id as Types.ObjectId);
    return String(ownedOrg._id);
  }
  const user = await User.findById(actorId).select('organizationId name').lean().exec();
  if (user?.organizationId) {
    await seedOrganizationRoles(user.organizationId);
    return String(user.organizationId);
  }
  const organization = await createOrganizationForAccount(
    user?.name?.trim() || preferredName?.trim() || 'Compañía',
    actorId
  );
  await User.updateOne(
    { _id: actorId, organizationId: { $exists: false } },
    { $set: { organizationId: organization._id } }
  ).exec();
  return String(organization._id);
}

export async function getActivePolicy(companyId: string, lang?: string) {
  const { organizationId } = await ensureCompanyOrganization(companyId, lang);
  const policy = await ensureOrganizationPolicy(organizationId);
  assertOrThrow(policy, 503, getServerTexts(lang).AUTHORIZATION_POLICY_UNAVAILABLE);
  return policy;
}

export async function isOrganizationOwner(
  actorId: string,
  organizationId: string,
  session?: ClientSession
): Promise<boolean> {
  if (!Types.ObjectId.isValid(actorId) || !Types.ObjectId.isValid(organizationId)) return false;
  return Boolean(await Organization.exists({ _id: organizationId, ownerUserId: actorId }).session(session ?? null));
}

/**
 * Resolves all `organizationId`s where the actor is either the founding owner (`ownerUserId`)
 * or assigned a role granting the requested `organization:<action>` permission.
 */
async function resolveActorOrganizationIdsWithPermission(
  actorId: string,
  action?: OrganizationAction
): Promise<Set<string>> {
  if (!Types.ObjectId.isValid(actorId)) return new Set();
  const [ownedOrgs, assignments] = await Promise.all([
    Organization.find({ ownerUserId: actorId }).select('_id').lean().exec(),
    AuthorizationAssignment.find({ userId: actorId }).select('companyId roleKey').lean().exec(),
  ]);
  const orgIds = new Set(ownedOrgs.map(org => String(org._id)));
  if (!assignments.length) return orgIds;

  const companies = await Company.find({ _id: { $in: assignments.map(a => a.companyId) } })
    .select('_id organizationId')
    .lean<{ _id: Types.ObjectId; organizationId?: Types.ObjectId }[]>()
    .exec();
  const orgIdByCompany = new Map<string, string>();
  const candidateOrgIds = new Set<string>();
  for (const company of companies) {
    if (!company.organizationId) continue;
    const orgId = String(company.organizationId);
    orgIdByCompany.set(String(company._id), orgId);
    if (!orgIds.has(orgId)) candidateOrgIds.add(orgId);
  }
  if (!candidateOrgIds.size) return orgIds;

  if (!action) {
    // Only check orgs where actor holds a role granting at least one organization permission.
  }

  const orgIdList = [...candidateOrgIds];
  const [roles, policies] = await Promise.all([
    AuthorizationRole.find({ organizationId: { $in: orgIdList }, active: true })
      .select('organizationId key permissions')
      .lean()
      .exec(),
    Promise.all(orgIdList.map(orgId => ensureOrganizationPolicy(orgId))),
  ]);
  const policyByOrg = new Map(orgIdList.map((orgId, i) => [orgId, policies[i]]));
  const roleByOrgAndKey = new Map<string, IAuthorizationRole>();
  for (const role of roles) {
    if (role.organizationId) {
      roleByOrgAndKey.set(`${String(role.organizationId)}:${role.key}`, role as IAuthorizationRole);
    }
  }

  for (const assignment of assignments) {
    const orgId = orgIdByCompany.get(String(assignment.companyId));
    if (!orgId || orgIds.has(orgId)) continue;
    const role = roleByOrgAndKey.get(`${orgId}:${assignment.roleKey}`);
    const policy = policyByOrg.get(orgId);
    if (!role || !policy) continue;
    const perms = rolePermissions(role, policy.grants);
    const matches = action
      ? perms.some(p => p.resourceKey === 'organization' && p.actionKey === action)
      : perms.some(p => p.resourceKey === 'organization');
    if (matches) orgIds.add(orgId);
  }
  return orgIds;
}

export async function hasOrganizationPermission(
  actorId: string,
  organizationId: string,
  action: OrganizationAction,
  session?: ClientSession
): Promise<boolean> {
  if (!Types.ObjectId.isValid(actorId) || !Types.ObjectId.isValid(organizationId)) return false;
  if (await isOrganizationOwner(actorId, organizationId, session)) return true;

  const orgCompanies = await Company.find({ organizationId }).select('_id').session(session ?? null).lean().exec();
  if (!orgCompanies.length) return false;
  const assignments = await AuthorizationAssignment.find({
    userId: actorId,
    companyId: { $in: orgCompanies.map(c => c._id) },
  })
    .select('roleKey')
    .session(session ?? null)
    .lean()
    .exec();
  if (!assignments.length) return false;

  const roleKeys = [...new Set(assignments.map(a => a.roleKey))];
  const [roles, policy] = await Promise.all([
    AuthorizationRole.find({ organizationId, active: true, key: { $in: roleKeys } })
      .select('key permissions')
      .session(session ?? null)
      .lean()
      .exec(),
    ensureOrganizationPolicy(organizationId, session),
  ]);
  return roles.some(role =>
    rolePermissions(role, policy.grants).some(
      p => p.resourceKey === 'organization' && p.actionKey === action
    )
  );
}

export async function getAccountCapabilities(
  actorId: string,
  activeCompanyId?: string
): Promise<AccountCapabilitiesResponse> {
  if (!Types.ObjectId.isValid(actorId)) {
    return {
      isOrganizationOwner: false,
      canCreateCompany: false,
      canManageRoles: false,
      canManageUsers: false,
      canManageOtherCompanies: false,
    };
  }
  if (activeCompanyId && Types.ObjectId.isValid(activeCompanyId)) {
    const company = await Company.findById(activeCompanyId)
      .select('organizationId')
      .lean<{ organizationId?: Types.ObjectId } | null>()
      .exec();
    if (!company?.organizationId) {
      return {
        isOrganizationOwner: false,
        canCreateCompany: false,
        canManageRoles: false,
        canManageUsers: false,
        canManageOtherCompanies: false,
      };
    }
    const orgId = String(company.organizationId);
    const [owner, createCompany, manageRoles, manageUsers, manageOther] = await Promise.all([
      isOrganizationOwner(actorId, orgId),
      hasOrganizationPermission(actorId, orgId, 'create_company'),
      hasOrganizationPermission(actorId, orgId, 'manage_roles'),
      hasOrganizationPermission(actorId, orgId, 'manage_users'),
      hasOrganizationPermission(actorId, orgId, 'manage_other_companies'),
    ]);
    return {
      isOrganizationOwner: owner,
      canCreateCompany: createCompany,
      canManageRoles: manageRoles,
      canManageUsers: manageUsers,
      canManageOtherCompanies: manageOther,
    };
  }
  const ownedExists = Boolean(await Organization.exists({ ownerUserId: actorId }));
  const [createOrgs, roleOrgs, userOrgs, otherOrgs] = await Promise.all([
    resolveActorOrganizationIdsWithPermission(actorId, 'create_company'),
    resolveActorOrganizationIdsWithPermission(actorId, 'manage_roles'),
    resolveActorOrganizationIdsWithPermission(actorId, 'manage_users'),
    resolveActorOrganizationIdsWithPermission(actorId, 'manage_other_companies'),
  ]);
  return {
    isOrganizationOwner: ownedExists,
    canCreateCompany: ownedExists || createOrgs.size > 0,
    canManageRoles: ownedExists || roleOrgs.size > 0,
    canManageUsers: ownedExists || userOrgs.size > 0,
    canManageOtherCompanies: ownedExists || otherOrgs.size > 0,
  };
}

export async function isActorAnyOrganizationAdmin(actorId: string): Promise<boolean> {
  if (!Types.ObjectId.isValid(actorId)) return false;
  const orgs = await resolveActorOrganizationIdsWithPermission(actorId, 'create_company');
  return orgs.size > 0;
}

export async function requireCanCreateCompany(
  userId: string,
  lang?: string,
  activeCompanyId?: string,
  session?: ClientSession
): Promise<void> {
  assertObjectId(userId, lang);
  const t = getServerTexts(lang);
  if (activeCompanyId && Types.ObjectId.isValid(activeCompanyId)) {
    const company = await Company.findById(activeCompanyId)
      .select('organizationId')
      .session(session ?? null)
      .lean<{ organizationId?: Types.ObjectId } | null>()
      .exec();
    assertOrThrow(company?.organizationId, 403, t.ERR_COMPANY_ACCESS_DENIED);
    const allowed = await hasOrganizationPermission(
      userId,
      String(company.organizationId),
      'create_company',
      session
    );
    assertOrThrow(allowed, 403, t.ERR_COMPANY_ACCESS_DENIED);
    return;
  }
  const orgs = await resolveActorOrganizationIdsWithPermission(userId, 'create_company');
  assertOrThrow(orgs.size > 0, 403, t.ERR_COMPANY_ACCESS_DENIED);
}

export async function authorizePolicyManagement(
  actorId: string,
  companyId: string,
  lang?: string
): Promise<void> {
  assertObjectId(actorId, lang);
  assertObjectId(companyId, lang);
  const { organizationId } = await ensureCompanyOrganization(companyId, lang);
  const [owner, canManageOther, canManageRolesOrg, hasDirectManageRoles] = await Promise.all([
    isOrganizationOwner(actorId, organizationId),
    hasOrganizationPermission(actorId, organizationId, 'manage_other_companies'),
    hasOrganizationPermission(actorId, organizationId, 'manage_roles'),
    hasCompanyPermission(actorId, companyId, 'organization', 'manage_roles'),
  ]);
  const allowed = owner || (canManageOther && canManageRolesOrg) || hasDirectManageRoles;
  assertOrThrow(allowed, 403, getServerTexts(lang).ERR_COMPANY_ACCESS_DENIED);
}

export async function getPolicyResponse(companyId: string, actorId?: string, lang?: string) {
  if (actorId !== undefined) {
    await authorizePolicyManagement(actorId, companyId, lang);
  }
  const { organizationId } = await ensureCompanyOrganization(companyId, lang);
  const [policy, roles, delegablePairs] = await Promise.all([
    ensureOrganizationPolicy(organizationId),
    AuthorizationRole.find(baseRolesForOrganization(organizationId))
      .sort({ hierarchyLevel: -1 })
      .lean()
      .exec(),
    actorId !== undefined ? allowedDelegablePermissions(actorId, organizationId) : Promise.resolve(null),
  ]);
  const delegableKeys = delegablePairs ? new Set(delegablePairs.map(permissionKey)) : null;
  const actorIds = [
    ...new Set(
      policy.history
        .map(item => item.actorId)
        .filter(id => Types.ObjectId.isValid(id))
    ),
  ];
  const actors = actorIds.length
    ? await User.find({ _id: { $in: actorIds } })
        .select('name email')
        .lean()
        .exec()
    : [];
  const actorsById = new Map(actors.map(actor => [String(actor._id), actor]));
  return {
    companyId,
    revision: policy.revision,
    roles: roles.map(({ key, name, hierarchyLevel }) => ({ key, name, hierarchyLevel })),
    catalog: Object.entries(AUTHORIZATION_CATALOG)
      .map(([resourceKey, actions]) => {
        const filteredActions = delegableKeys
          ? actions.filter(actionKey => delegableKeys.has(`${resourceKey}:${actionKey}`))
          : [...actions];
        return {
          resourceKey: resourceKey as AuthorizationResource,
          actions: filteredActions as AuthorizationAction[],
        };
      })
      .filter(entry => entry.actions.length > 0),
    grants: policy.grants,
    history: policy.history
      .slice()
      .sort((a, b) => b.revision - a.revision)
      .map(item => {
        const actor = actorsById.get(item.actorId);
        return {
          revision: item.revision,
          grants: normalizePolicyGrants(item.grants),
          actorId: item.actorId,
          ...(actor?.name ? { actorName: actor.name } : {}),
          ...(actor?.email ? { actorEmail: actor.email } : {}),
          createdAt: item.createdAt.toISOString(),
        };
      }),
  };
}

export async function listCompanyRoles(companyId: string) {
  const { organizationId } = await ensureCompanyOrganization(companyId);
  return AuthorizationRole.find(rolesForOrganization(organizationId, companyId))
    .select('key name hierarchyLevel permissions')
    .sort({ hierarchyLevel: -1, name: 1 })
    .lean()
    .exec()
    .then(roles =>
      roles.map(({ key, name, hierarchyLevel, permissions }) => ({
        key,
        name,
        hierarchyLevel,
        ...(permissions !== undefined ? { permissions } : {}),
      }))
    );
}

export async function getOrganizationRoleMemberCounts(
  companyId: string
): Promise<Map<string, number>> {
  const { organizationId } = await ensureCompanyOrganization(companyId);
  const orgCompanies = await Company.find({ organizationId }).select('_id').lean().exec();
  if (!orgCompanies.length) return new Map();
  const aggregated = await AuthorizationAssignment.aggregate<{ _id: string; count: number }>([
    { $match: { companyId: { $in: orgCompanies.map(c => c._id) } } },
    { $group: { _id: '$roleKey', count: { $sum: 1 } } },
  ]).exec();
  return new Map(aggregated.map(entry => [entry._id, entry.count]));
}

async function allowedDelegablePermissions(
  actorId: string,
  organizationId: string
): Promise<PermissionPair[]> {
  const canDelegateOtherCompanies = await hasOrganizationPermission(
    actorId,
    organizationId,
    'manage_other_companies'
  );
  if (canDelegateOtherCompanies) return ALL_CATALOG_PERMISSION_PAIRS;
  return ALL_CATALOG_PERMISSION_PAIRS.filter(
    p => !(p.resourceKey === 'organization' && p.actionKey === 'manage_other_companies')
  );
}

export async function listDelegableCompanyPermissions(
  actorId: string,
  companyId: string,
  lang?: string
) {
  await authorizePolicyManagement(actorId, companyId, lang);
  const { organizationId } = await ensureCompanyOrganization(companyId, lang);
  return allowedDelegablePermissions(actorId, organizationId);
}

function validateCompanyRolePermissions(
  permissions: PermissionPair[],
  allowedList: readonly PermissionPair[],
  lang?: string
) {
  const allowed = new Set(allowedList.map(permissionKey));
  const requested = new Set(permissions.map(permissionKey));
  assertOrThrow(
    requested.size > 0 &&
      requested.size === permissions.length &&
      [...requested].every(permission => allowed.has(permission)),
    400,
    getServerTexts(lang).AUTHORIZATION_INVALID_INPUT
  );
}

async function emitOrgWideCompanyLog(
  organizationId: string,
  buildEvent: (companyId: string, dataDbName?: string) => CompanyLogInput | null
): Promise<void> {
  const companies = await Company.find({ organizationId })
    .select('_id dataDbName')
    .lean<{ _id: Types.ObjectId; dataDbName?: string }[]>()
    .exec();
  if (!companies.length) return;
  const eventId = randomUUID();
  await Promise.all(
    companies.map(company => {
      const event = buildEvent(String(company._id), company.dataDbName);
      return event ? recordCommittedCompanyLog({ ...event, eventId }) : Promise.resolve();
    })
  );
}

async function writeCustomCompanyRole(
  actorId: string,
  companyId: string,
  lang: string | undefined,
  write: (
    session: ClientSession,
    allowedPermissions: PermissionPair[],
    organizationId: string
  ) => Promise<void>
): Promise<string> {
  await authorizePolicyManagement(actorId, companyId, lang);
  const t = getServerTexts(lang);
  const { organizationId } = await ensureCompanyOrganization(companyId, lang);
  const allowedPermissions = await allowedDelegablePermissions(actorId, organizationId);
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const orgUpdated = await Company.updateMany(
        { organizationId },
        { $inc: { authorizationRevision: 1 } },
        { session }
      ).exec();
      assertOrThrow(orgUpdated.matchedCount > 0, 404, t.ERR_COMPANY_NOT_FOUND);
      await bumpOrganizationAuthzRevision(organizationId, session);
      await write(session, allowedPermissions, organizationId);
    });
  } finally {
    await session.endSession();
  }
  return organizationId;
}

export async function createCompanyRole(
  actorId: string,
  companyId: string,
  name: string,
  permissions: PermissionPair[],
  lang?: string
) {
  const role = {
    key: `company-${new Types.ObjectId().toHexString()}`,
    name,
    hierarchyLevel: 1,
    permissions,
  };
  const organizationId = await writeCustomCompanyRole(
    actorId,
    companyId,
    lang,
    async (session, allowedPermissions, orgId) => {
      validateCompanyRolePermissions(permissions, allowedPermissions, lang);
      await AuthorizationRole.create([{ organizationId: orgId, companyId, ...role }], { session });
    }
  );
  await emitOrgWideCompanyLog(organizationId, (targetCompanyId, dataDbName) => ({
    companyId: targetCompanyId,
    ...(dataDbName ? { dataDbName } : {}),
    category: 'roles',
    actionCode: 'company_role.created',
    result: 'success',
    actor: { type: 'user', id: actorId },
    entity: { type: 'company_role', id: role.key, label: name },
    changes: [
      { id: 'name', field: 'name', after: name },
      ...permissions.map((permission, index) => ({
        id: `added:${index}`,
        field: 'grant',
        after: `${role.key}:${permissionKey(permission)}`,
      })),
    ],
  }));
  return role;
}

export async function updateCompanyRole(
  actorId: string,
  companyId: string,
  key: string,
  name: string,
  permissions: PermissionPair[],
  lang?: string
) {
  const t = getServerTexts(lang);
  let previousRole: { name: string; permissions?: PermissionPair[] } | null = null;
  const organizationId = await writeCustomCompanyRole(
    actorId,
    companyId,
    lang,
    async (session, allowedPermissions, orgId) => {
      validateCompanyRolePermissions(permissions, allowedPermissions, lang);
      const roleFilter = {
        key,
        ...rolesForOrganization(orgId, companyId),
        permissions: { $exists: true },
      };
      previousRole = await AuthorizationRole.findOne(roleFilter)
        .session(session)
        .lean<{ name: string; permissions?: PermissionPair[] } | null>()
        .exec();
      assertOrThrow(previousRole, 404, t.AUTHORIZATION_CUSTOM_ROLE_NOT_FOUND);
      const updated = await AuthorizationRole.updateOne(
        roleFilter,
        { $set: { name, permissions } },
        { session }
      ).exec();
      assertOrThrow(updated.matchedCount, 404, t.AUTHORIZATION_CUSTOM_ROLE_NOT_FOUND);
    }
  );
  if (previousRole) {
    const previous = previousRole as { name: string; permissions?: PermissionPair[] };
    const beforeSet = new Set((previous.permissions ?? []).map(p => `${key}:${permissionKey(p)}`));
    const afterSet = new Set(permissions.map(p => `${key}:${permissionKey(p)}`));
    const changes = [
      ...(previous.name !== name
        ? [{ id: 'name', field: 'name', before: previous.name, after: name }]
        : []),
      ...[...beforeSet]
        .filter(value => !afterSet.has(value))
        .map((value, index) => ({
          id: `removed:${index}`,
          field: 'grant',
          before: value,
        })),
      ...[...afterSet]
        .filter(value => !beforeSet.has(value))
        .map((value, index) => ({
          id: `added:${index}`,
          field: 'grant',
          after: value,
        })),
    ];
    if (changes.length > 0) {
      await emitOrgWideCompanyLog(organizationId, (targetCompanyId, dataDbName) => ({
        companyId: targetCompanyId,
        ...(dataDbName ? { dataDbName } : {}),
        category: 'roles',
        actionCode: 'company_role.updated',
        result: 'success',
        actor: { type: 'user', id: actorId },
        entity: { type: 'company_role', id: key, label: name },
        changes,
      }));
    }
  }
}

export async function deleteCompanyRole(
  actorId: string,
  companyId: string,
  key: string,
  lang?: string
) {
  const t = getServerTexts(lang);
  assertOrThrow(key !== 'admin', 403, t.AUTHORIZATION_ADMIN_ROLE_DELETE_FORBIDDEN);
  let deletedRole: { name: string; permissions?: PermissionPair[] } | null = null;
  let removedPolicyGrants: AuthorizationGrantRecord[] = [];
  const organizationId = await writeCustomCompanyRole(actorId, companyId, lang, async (session, _allowed, orgId) => {
    const existing = await AuthorizationRole.findOne({
      key,
      ...rolesForOrganization(orgId, companyId),
    })
      .session(session)
      .lean<{ _id: Types.ObjectId; name: string; permissions?: PermissionPair[] } | null>()
      .exec();
    assertOrThrow(existing, 404, t.AUTHORIZATION_CUSTOM_ROLE_NOT_FOUND);
    const orgCompanies = await Company.find({ organizationId: orgId })
      .select('_id')
      .session(session)
      .lean<{ _id: Types.ObjectId }[]>()
      .exec();
    const orgCompanyIds = orgCompanies.map(c => c._id);
    const assignment = await AuthorizationAssignment.exists({
      companyId: { $in: orgCompanyIds },
      roleKey: key,
    })
      .session(session)
      .exec();
    const pendingInvitation = assignment
      ? null
      : await PendingCompanyInvitation.exists({
          companyId: { $in: orgCompanyIds },
          roleKey: key,
          expiresAt: { $gt: new Date() },
        })
          .session(session)
          .exec();
    assertOrThrow(!assignment && !pendingInvitation, 409, t.AUTHORIZATION_CUSTOM_ROLE_IN_USE);
    await AuthorizationRole.updateOne(
      { _id: existing._id },
      { $set: { active: false } },
      { session }
    ).exec();

    // Remove base role grants from central policy AND advance revision/history atomically.
    const policy = await ensureOrganizationPolicy(orgId, session);
    const matching = policy.grants.filter(g => g.roleKey === key);
    if (matching.length > 0) {
      removedPolicyGrants = matching;
      const nextGrants = policy.grants.filter(g => g.roleKey !== key);
      const nextRevision = policy.revision + 1;
      const now = new Date();
      await AuthorizationPolicy.updateOne(
        { organizationId: orgId },
        {
          $set: { grants: nextGrants, revision: nextRevision, updatedAt: now, updatedBy: actorId },
          $push: {
            history: {
              $each: [{ revision: nextRevision, grants: nextGrants, actorId, createdAt: now }],
              $slice: -MAX_POLICY_HISTORY,
            },
          },
        },
        { session }
      ).exec();
    }
    deletedRole = existing;
  });

  if (deletedRole) {
    const deleted = deletedRole as { name: string; permissions?: PermissionPair[] };
    const removedList = deleted.permissions ?? removedPolicyGrants;
    await emitOrgWideCompanyLog(organizationId, (targetCompanyId, dataDbName) => ({
      companyId: targetCompanyId,
      ...(dataDbName ? { dataDbName } : {}),
      category: 'roles',
      actionCode: 'company_role.deleted',
      result: 'success',
      actor: { type: 'user', id: actorId },
      entity: { type: 'company_role', id: key, label: deleted.name },
      changes: [
        { id: 'name', field: 'name', before: deleted.name },
        ...removedList.map((permission, index) => ({
          id: `removed:${index}`,
          field: 'grant',
          before: `${key}:${permissionKey(permission)}`,
        })),
      ],
    }));
  }
}

export async function getEffectivePermissions(
  userId: string,
  companyId: string,
  lang?: string
): Promise<CompanyPermissionsResponse> {
  assertObjectId(userId, lang);
  assertObjectId(companyId, lang);
  const t = getServerTexts(lang);
  const [{ organizationId }, assignment] = await Promise.all([
    ensureCompanyOrganization(companyId, lang),
    AuthorizationAssignment.findOne({ userId, companyId }).lean().exec(),
  ]);
  assertOrThrow(assignment, 403, t.ERR_COMPANY_ACCESS_DENIED);
  const [policy, role, isOwner, orgDoc] = await Promise.all([
    ensureOrganizationPolicy(organizationId),
    AuthorizationRole.findOne({
      ...rolesForOrganization(organizationId, companyId),
      key: assignment.roleKey,
    })
      .lean()
      .exec(),
    isOrganizationOwner(userId, organizationId),
    Organization.findById(organizationId)
      .select('authzRevision')
      .lean<{ authzRevision?: number } | null>()
      .exec(),
  ]);
  assertOrThrow(role, 403, t.ERR_COMPANY_ACCESS_DENIED);

  const rawPermissions = rolePermissions(role, policy.grants);
  const seen = new Set(rawPermissions.map(permissionKey));
  if (isOwner) {
    for (const action of AUTHORIZATION_CATALOG.organization) {
      const k = `organization:${action}`;
      if (!seen.has(k)) {
        rawPermissions.push({ resourceKey: 'organization', actionKey: action });
        seen.add(k);
      }
    }
  }
  const permissions = rawPermissions.flatMap(item => {
    const permission = { resource: item.resourceKey, action: item.actionKey };
    if (
      permission.resource === 'log' &&
      !Object.prototype.hasOwnProperty.call(AUTHORIZATION_CATALOG, 'log')
    ) {
      return [];
    }
    assertOrThrow(isCatalogPermission(permission), 503, t.AUTHORIZATION_POLICY_UNAVAILABLE);
    return [permission];
  });
  return {
    companyId,
    roleKey: assignment.roleKey,
    permissions,
    authzRevision: formatAuthzRevision(organizationId, orgDoc?.authzRevision ?? 1),
  };
}

export async function hasCompanyPermission(
  userId: string,
  companyId: string,
  resourceKey: AuthorizationResource,
  actionKey: AuthorizationAction
): Promise<boolean> {
  if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(companyId)) return false;
  let organizationId: string;
  let assignment: { roleKey: string } | null;
  try {
    const [org, foundAssignment] = await Promise.all([
      ensureCompanyOrganization(companyId),
      AuthorizationAssignment.findOne({ userId, companyId }).select('roleKey').lean().exec(),
    ]);
    organizationId = org.organizationId;
    assignment = foundAssignment;
  } catch (error) {
    if ((error as { status?: number })?.status === 404) return false;
    throw error;
  }
  if (!assignment) return false;
  const [policy, role, isOwner] = await Promise.all([
    ensureOrganizationPolicy(organizationId),
    AuthorizationRole.findOne({
      ...rolesForOrganization(organizationId, companyId),
      key: assignment.roleKey,
    })
      .lean()
      .exec(),
    resourceKey === 'organization' ? isOrganizationOwner(userId, organizationId) : Promise.resolve(false),
  ]);
  if (isOwner && resourceKey === 'organization') return true;
  if (!role) return false;
  return rolePermissions(role, policy.grants).some(
    item => item.resourceKey === resourceKey && item.actionKey === actionKey
  );
}

export async function requireCompanyPermission(
  userId: string,
  companyId: string,
  resourceKey: AuthorizationResource,
  actionKey: AuthorizationAction,
  lang?: string
): Promise<void> {
  assertObjectId(userId, lang);
  assertObjectId(companyId, lang);
  assertOrThrow(
    await hasCompanyPermission(userId, companyId, resourceKey, actionKey),
    403,
    getServerTexts(lang).ERR_COMPANY_ACCESS_DENIED
  );
}

export async function getCompanyIdsForUser(userId: string): Promise<string[]> {
  const assignments = await AuthorizationAssignment.find({ userId })
    .select('companyId')
    .lean()
    .exec();
  if (!assignments.length) return [];
  const companyIds = assignments.map(item => item.companyId);
  const companies = await Company.find({ _id: { $in: companyIds } }).select('_id').lean().exec();
  return companies.map(company => String(company._id));
}

export async function listAccountMemberships(userId: string): Promise<AccountMembershipSummary[]> {
  assertObjectId(userId);
  const assignments = await AuthorizationAssignment.find({ userId })
    .select('companyId roleKey')
    .lean()
    .exec();
  if (!assignments.length) return [];

  const [companies, roles] = await Promise.all([
    Company.find({ _id: { $in: assignments.map(item => item.companyId) } })
      .select('name organizationId')
      .lean<{ _id: Types.ObjectId; name: string; organizationId?: Types.ObjectId }[]>()
      .exec(),
    AuthorizationRole.find({ key: { $in: assignments.map(item => item.roleKey) } })
      .select('key name organizationId')
      .lean()
      .exec(),
  ]);
  const companyById = new Map(companies.map(company => [String(company._id), company]));
  const orgRoleNames = new Map<string, string>();
  const fallbackRoleNames = new Map<string, string>();
  for (const role of roles) {
    if (role.organizationId) {
      orgRoleNames.set(`${String(role.organizationId)}:${role.key}`, role.name);
    }
    if (!fallbackRoleNames.has(role.key)) {
      fallbackRoleNames.set(role.key, role.name);
    }
  }

  return assignments
    .flatMap(assignment => {
      const companyId = String(assignment.companyId);
      const company = companyById.get(companyId);
      if (!company) return [];
      const scopedName = company.organizationId
        ? orgRoleNames.get(`${String(company.organizationId)}:${assignment.roleKey}`)
        : undefined;
      return [
        {
          companyId,
          companyName: company.name,
          roleKey: assignment.roleKey,
          roleName: scopedName ?? fallbackRoleNames.get(assignment.roleKey) ?? assignment.roleKey,
        },
      ];
    })
    .sort((left, right) => left.companyName.localeCompare(right.companyName));
}

const UNORGED_USER_FILTER = {
  $or: [{ organizationId: { $exists: false } }, { organizationId: null }],
};

/**
 * Resolves all user IDs linked to an organization's empresas via active assignments OR
 * un-orged legacy records (AuthorizationAssignmentAudit / User.companyIds) while keeping
 * users assigned to a foreign Organization strictly isolated.
 */
async function resolveScopedOrganizationUserIds(
  orgCompanyIds: Types.ObjectId[],
  filterUserIds?: (string | Types.ObjectId)[],
  session?: ClientSession
): Promise<string[]> {
  if (orgCompanyIds.length === 0 || (filterUserIds && filterUserIds.length === 0)) return [];
  const activeFilter: Record<string, unknown> = { companyId: { $in: orgCompanyIds } };
  const auditFilter: Record<string, unknown> = { companyId: { $in: orgCompanyIds } };
  if (filterUserIds) {
    activeFilter.userId = { $in: filterUserIds };
    auditFilter.targetUserId = { $in: filterUserIds };
  }

  let assignments: { userId: Types.ObjectId }[];
  let auditedIds: Types.ObjectId[];
  if (session) {
    assignments = await AuthorizationAssignment.find(activeFilter)
      .select('userId')
      .session(session)
      .lean<{ userId: Types.ObjectId }[]>()
      .exec();
    auditedIds = (await AuthorizationAssignmentAudit.distinct('targetUserId', auditFilter)
      .session(session)
      .exec()) as Types.ObjectId[];
  } else {
    [assignments, auditedIds] = await Promise.all([
      AuthorizationAssignment.find(activeFilter)
        .select('userId')
        .lean<{ userId: Types.ObjectId }[]>()
        .exec(),
      AuthorizationAssignmentAudit.distinct('targetUserId', auditFilter).exec() as Promise<Types.ObjectId[]>,
    ]);
  }

  const activeUserIds = [...new Set(assignments.map(a => String(a.userId)))];
  const activeUserIdSet = new Set(activeUserIds);
  const legacyOr: Record<string, unknown>[] = [{ companyIds: { $in: orgCompanyIds } }];
  if (auditedIds.length > 0) legacyOr.push({ _id: { $in: auditedIds } });

  const legacyUsers = await User.find({
    ...(filterUserIds ? { _id: { $in: filterUserIds } } : {}),
    $and: [UNORGED_USER_FILTER, { $or: legacyOr }],
  })
    .select('_id')
    .session(session ?? null)
    .lean<{ _id: Types.ObjectId }[]>()
    .exec();

  const legacyCandidateIds = legacyUsers
    .map(u => String(u._id))
    .filter(id => !activeUserIdSet.has(id));
  if (legacyCandidateIds.length === 0) return activeUserIds;

  const foreignAssignedUserIds = (await AuthorizationAssignment.distinct('userId', {
    userId: { $in: legacyCandidateIds },
    companyId: { $nin: orgCompanyIds },
  })
    .session(session ?? null)
    .exec()) as Types.ObjectId[];
  const foreignSet = new Set(foreignAssignedUserIds.map(String));
  const safeLegacyIds = legacyCandidateIds.filter(id => !foreignSet.has(id));

  return [...new Set([...activeUserIds, ...safeLegacyIds])];
}

/**
 * Persists a user's owning Compañía (`User.organizationId`) when unset and no active
 * membership ties them to another Compañía, so revoking their last empresa never drops
 * them from Compañía membership lists or prevents re-assignment.
 */
export async function ensureUsersOrganizationIfExclusive(
  userIds: (string | Types.ObjectId)[],
  organizationId: string,
  orgCompanyIds: Types.ObjectId[],
  session: ClientSession
): Promise<void> {
  if (userIds.length === 0) return;
  const unorgedUsers = await User.find({ _id: { $in: userIds }, ...UNORGED_USER_FILTER })
    .select('_id')
    .session(session)
    .lean<{ _id: Types.ObjectId }[]>()
    .exec();
  if (unorgedUsers.length === 0) return;

  const candidateIds = unorgedUsers.map(u => u._id);
  const [externalAssignments, foreignOwnedOrgs] = await Promise.all([
    AuthorizationAssignment.find({
      userId: { $in: candidateIds },
      ...(orgCompanyIds.length > 0 ? { companyId: { $nin: orgCompanyIds } } : {}),
    })
      .select('userId')
      .session(session)
      .lean<{ userId: Types.ObjectId }[]>()
      .exec(),
    Organization.find({
      ownerUserId: { $in: candidateIds },
      _id: { $ne: new Types.ObjectId(organizationId) },
    })
      .select('ownerUserId')
      .session(session)
      .lean<{ ownerUserId: Types.ObjectId }[]>()
      .exec(),
  ]);
  const externalSet = new Set([
    ...externalAssignments.map(a => String(a.userId)),
    ...foreignOwnedOrgs.map(o => String(o.ownerUserId)),
  ]);
  const claimableIds = candidateIds.filter(id => !externalSet.has(String(id)));
  if (claimableIds.length === 0) return;

  await User.updateMany(
    { _id: { $in: claimableIds }, ...UNORGED_USER_FILTER },
    { $set: { organizationId: new Types.ObjectId(organizationId) } },
    { session }
  ).exec();
}

export async function resolveManagedUsersScope(
  actorId: string,
  companyId?: string,
  lang?: string
): Promise<{
  organizationId: string;
  organizationIds?: string[];
  companyIds: string[];
  visibleCompanyIds: string[];
  assignedUserIds: string[];
}> {
  assertObjectId(actorId, lang);
  const t = getServerTexts(lang);

  if (!companyId) {
    const manageOrgIds = [...(await resolveActorOrganizationIdsWithPermission(actorId, 'manage_users'))];
    assertOrThrow(manageOrgIds.length > 0, 403, t.ERR_COMPANY_ACCESS_DENIED);
    const [orgCompanies, actorAssignments, ownedOrgs] = await Promise.all([
      Company.find({ organizationId: { $in: manageOrgIds } }).select('_id organizationId').lean<{ _id: Types.ObjectId; organizationId?: Types.ObjectId }[]>().exec(),
      AuthorizationAssignment.find({ userId: actorId }).select('companyId').lean().exec(),
      Organization.find({ _id: { $in: manageOrgIds }, ownerUserId: actorId }).select('_id').lean().exec(),
    ]);
    const ownerOrgSet = new Set(ownedOrgs.map(o => String(o._id)));
    const otherPermOrgs = await resolveActorOrganizationIdsWithPermission(actorId, 'manage_other_companies');
    const fullOrgSet = new Set([...ownerOrgSet, ...otherPermOrgs]);
    const actorCompanySet = new Set(actorAssignments.map(a => String(a.companyId)));
    const orgObjectIds = orgCompanies.map(c => c._id);
    const companyIds = orgObjectIds.map(id => String(id));
    const visibleCompanyIds = orgCompanies
      .filter(c => fullOrgSet.has(String(c.organizationId ?? '')) || actorCompanySet.has(String(c._id)))
      .map(c => String(c._id));
    const assignedUserIds = await resolveScopedOrganizationUserIds(orgObjectIds);
    return {
      organizationId: manageOrgIds[0],
      organizationIds: manageOrgIds,
      companyIds,
      visibleCompanyIds,
      assignedUserIds,
    };
  }

  assertObjectId(companyId, lang);
  const { organizationId } = await ensureCompanyOrganization(companyId, lang);
  const [owner, canManageOther, canManageOrgUsers, canReadInCompany, canAssignInCompany] =
    await Promise.all([
      isOrganizationOwner(actorId, organizationId),
      hasOrganizationPermission(actorId, organizationId, 'manage_other_companies'),
      hasOrganizationPermission(actorId, organizationId, 'manage_users'),
      hasCompanyPermission(actorId, companyId, 'company_membership', 'read'),
      hasCompanyPermission(actorId, companyId, 'company_membership', 'assign'),
    ]);
  const reachable =
    owner || (canManageOther && canManageOrgUsers) || canReadInCompany || canAssignInCompany;
  assertOrThrow(reachable, 403, t.ERR_COMPANY_ACCESS_DENIED);

  const orgCompanies = await Company.find({ organizationId }).select('_id').lean().exec();
  const orgObjectIds = orgCompanies.map(c => c._id);
  const companyIds = orgObjectIds.map(id => String(id));
  let visibleCompanyIds = companyIds;
  if (!owner && !canManageOther && orgObjectIds.length > 0) {
    const actorAssignments = await AuthorizationAssignment.find({
      userId: actorId,
      companyId: { $in: orgObjectIds },
    })
      .select('companyId')
      .lean()
      .exec();
    visibleCompanyIds = actorAssignments.map(a => String(a.companyId));
  }
  const assignedUserIds = await resolveScopedOrganizationUserIds(orgObjectIds);
  return { organizationId, companyIds, visibleCompanyIds, assignedUserIds };
}

export async function getExcludedUserIdsForCompany(companyId: string): Promise<string[]> {
  assertObjectId(companyId);
  const rows = await AuthorizationAssignment.find({ companyId })
    .select('userId')
    .lean()
    .exec();
  return [...new Set(rows.map(row => String(row.userId)))];
}

export async function listManagedUserMemberships(userIds: string[], scopedCompanyIds?: string[]) {
  const membershipsByUser = new Map<
    string,
    { companyId: string; companyName: string; roleKey: string }[]
  >();
  if (!userIds.length) return membershipsByUser;
  if (scopedCompanyIds && scopedCompanyIds.length === 0) return membershipsByUser;

  const assignmentFilter: Record<string, unknown> = { userId: { $in: userIds } };
  if (scopedCompanyIds) {
    assignmentFilter.companyId = { $in: scopedCompanyIds };
  }
  const assignments = await AuthorizationAssignment.find(assignmentFilter)
    .select('userId companyId roleKey')
    .lean()
    .exec();
  const companies = await Company.find({ _id: { $in: assignments.map(item => item.companyId) } })
    .select('name')
    .lean()
    .exec();
  const names = new Map(companies.map(company => [String(company._id), company.name]));
  for (const assignment of assignments) {
    const companyId = String(assignment.companyId);
    const companyName = names.get(companyId);
    if (companyName === undefined) continue;
    const userId = String(assignment.userId);
    const memberships = membershipsByUser.get(userId) ?? [];
    memberships.push({ companyId, companyName, roleKey: assignment.roleKey });
    membershipsByUser.set(userId, memberships);
  }
  for (const memberships of membershipsByUser.values()) {
    memberships.sort((a, b) => a.companyName.localeCompare(b.companyName));
  }
  return membershipsByUser;
}

export async function canActorReachCompanyAction(
  actorId: string,
  organizationId: string,
  companyId: string,
  action: 'assign' | 'update' | 'delete' | 'create'
): Promise<boolean> {
  if (!Types.ObjectId.isValid(companyId) || !Types.ObjectId.isValid(organizationId)) return false;
  const companyInOrg = await Company.exists({ _id: companyId, organizationId });
  if (!companyInOrg) return false;
  if (await isOrganizationOwner(actorId, organizationId)) return true;
  const [hasDirect, canManageOther, canManageUsers] = await Promise.all([
    hasCompanyPermission(actorId, companyId, 'company_membership', action),
    hasOrganizationPermission(actorId, organizationId, 'manage_other_companies'),
    hasOrganizationPermission(actorId, organizationId, 'manage_users'),
  ]);
  if (hasDirect) return true;
  if (canManageOther && canManageUsers) return true;
  if (canManageOther) {
    const orgCompanies = await Company.find({ organizationId }).select('_id').lean().exec();
    const actorAssignments = await AuthorizationAssignment.find({
      userId: actorId,
      companyId: { $in: orgCompanies.map(c => c._id) },
    })
      .select('roleKey')
      .lean()
      .exec();
    if (!actorAssignments.length) return false;
    const policy = await ensureOrganizationPolicy(organizationId);
    const roles = await AuthorizationRole.find({
      organizationId,
      active: true,
      key: { $in: actorAssignments.map(a => a.roleKey) },
    })
      .select('key permissions')
      .lean()
      .exec();
    return roles.some(role =>
      rolePermissions(role, policy.grants).some(
        p => p.resourceKey === 'company_membership' && p.actionKey === action
      )
    );
  }
  return false;
}

export async function listUserMembershipOptions(
  actorId: string,
  userId: string,
  lang?: string,
  scopedCompanyId?: string
) {
  const t = getServerTexts(lang);
  assertObjectId(actorId, lang);
  assertObjectId(userId, lang);

  let organizationId: string | null = null;
  let allowedOrgIds: Set<string>;
  if (scopedCompanyId) {
    ({ organizationId } = await ensureCompanyOrganization(scopedCompanyId, lang));
    const [canManageOrgUsers, canReadInCompany] = await Promise.all([
      hasOrganizationPermission(actorId, organizationId, 'manage_users'),
      hasCompanyPermission(actorId, scopedCompanyId, 'company_membership', 'read'),
    ]);
    assertOrThrow(canManageOrgUsers || canReadInCompany, 403, t.ERR_COMPANY_ACCESS_DENIED);
    allowedOrgIds = new Set([organizationId]);
  } else {
    allowedOrgIds = await resolveActorOrganizationIdsWithPermission(actorId, 'manage_users');
    assertOrThrow(allowedOrgIds.size > 0, 403, t.ERR_COMPANY_ACCESS_DENIED);
  }

  const targetUser = await User.findById(userId).select('organizationId').lean().exec();
  assertOrThrow(targetUser, 404, t.AUTHORIZATION_USER_NOT_FOUND);

  const orgCompanyDocs = await Company.find({ organizationId: { $in: [...allowedOrgIds] } })
    .select('_id name organizationId')
    .sort({ name: 1, _id: 1 })
    .lean<{ _id: Types.ObjectId; name: string; organizationId?: Types.ObjectId }[]>()
    .exec();

  const orgIds = orgCompanyDocs.map(c => c._id);
  const targetOrgId = targetUser.organizationId ? String(targetUser.organizationId) : undefined;
  const inDirectOrg = targetOrgId !== undefined && allowedOrgIds.has(targetOrgId);
  const belongsToOrg =
    inDirectOrg ||
    (await resolveScopedOrganizationUserIds(orgIds, [userId])).includes(userId);
  assertOrThrow(belongsToOrg, 404, t.AUTHORIZATION_USER_NOT_FOUND);

  const [actorAssignments, targetAssignments, roles, orgPolicies, ownedOrgs] = await Promise.all([
    AuthorizationAssignment.find({ userId: actorId }).select('companyId roleKey').lean().exec(),
    AuthorizationAssignment.find({ userId }).select('companyId roleKey').lean().exec(),
    AuthorizationRole.find({ organizationId: { $in: [...allowedOrgIds] }, active: true })
      .select('key name hierarchyLevel organizationId permissions')
      .sort({ hierarchyLevel: -1, name: 1 })
      .lean()
      .exec(),
    Promise.all([...allowedOrgIds].map(async orgId => [orgId, await ensureOrganizationPolicy(orgId)] as const)),
    Organization.find({ _id: { $in: [...allowedOrgIds] }, ownerUserId: actorId })
      .select('_id')
      .lean()
      .exec(),
  ]);
  const ownedOrgSet = new Set(ownedOrgs.map(o => String(o._id)));
  const policyByOrg = new Map(orgPolicies);
  const actorRoles = new Map(actorAssignments.map(item => [String(item.companyId), item.roleKey]));
  const targetRoles = new Map(targetAssignments.map(item => [String(item.companyId), item.roleKey]));

  const protectedCompanies = await AuthorizationAssignment.aggregate<{ _id: Types.ObjectId }>([
    { $match: { roleKey: 'admin', companyId: { $in: targetAssignments.map(item => item.companyId) } } },
    { $group: { _id: '$companyId', adminCount: { $sum: 1 } } },
    { $match: { adminCount: 1 } },
  ]);
  const lastAdminCompanies = new Set(protectedCompanies.map(item => String(item._id)));

  // Precompute org-level permissions for each allowed org.
  const orgCompanyIdsByOrg = new Map<string, string[]>();
  for (const company of orgCompanyDocs) {
    const orgId = String(company.organizationId ?? '');
    const list = orgCompanyIdsByOrg.get(orgId) ?? [];
    list.push(String(company._id));
    orgCompanyIdsByOrg.set(orgId, list);
  }

  return orgCompanyDocs.flatMap(company => {
    const companyId = String(company._id);
    const companyOrgId = String(company.organizationId ?? organizationId ?? '');
    const policy = policyByOrg.get(companyOrgId);
    const scopedRoles = roles.filter(r => String(r.organizationId ?? '') === companyOrgId);
    const roleByKey = new Map(scopedRoles.map(r => [r.key, r]));
    const isOwner = ownedOrgSet.has(companyOrgId);

    const orgCompanyIds = orgCompanyIdsByOrg.get(companyOrgId) ?? [];
    const actorOrgRoles = orgCompanyIds
      .map(cid => actorRoles.get(cid))
      .filter((k): k is string => k !== undefined)
      .map(k => roleByKey.get(k))
      .filter((r): r is NonNullable<typeof r> => r !== undefined);

    const canManageOtherCompanies =
      isOwner ||
      (policy
        ? actorOrgRoles.some(r =>
            rolePermissions(r, policy.grants).some(
              p => p.resourceKey === 'organization' && p.actionKey === 'manage_other_companies'
            )
          )
        : false);
    const canManageOrgUsers =
      isOwner ||
      (policy
        ? actorOrgRoles.some(r =>
            rolePermissions(r, policy.grants).some(
              p => p.resourceKey === 'organization' && p.actionKey === 'manage_users'
            )
          )
        : false);

    const actorRoleKey = actorRoles.get(companyId);
    const actorRoleDoc = actorRoleKey ? roleByKey.get(actorRoleKey) : undefined;
    const roleKey = targetRoles.get(companyId) ?? null;
    const canReach = isOwner || canManageOtherCompanies || actorRoleKey !== undefined;

    const hasCompanyPerm = (action: 'assign' | 'update' | 'delete') => {
      if (isOwner) return true;
      if (actorRoleDoc && policy) {
        if (
          rolePermissions(actorRoleDoc, policy.grants).some(
            p => p.resourceKey === 'company_membership' && p.actionKey === action
          )
        ) {
          return true;
        }
      }
      if (canManageOtherCompanies && policy) {
        return (
          canManageOrgUsers ||
          actorOrgRoles.some(r =>
            rolePermissions(r, policy.grants).some(
              p => p.resourceKey === 'company_membership' && p.actionKey === action
            )
          )
        );
      }
      return false;
    };

    // Always include ALL active org roles (including Administrador) so admin rows never render blank/raw key (A5.3).
    const assignableRoles = scopedRoles.map(({ key, name, hierarchyLevel }) => ({
      key,
      name,
      hierarchyLevel,
    }));

    const canAdd = canReach && roleKey === null && assignableRoles.length > 0 && hasCompanyPerm('assign');
    const protectedLastAdmin = lastAdminCompanies.has(companyId) && roleKey === 'admin';
    const canUpdate = canReach && roleKey !== null && userId !== actorId && !protectedLastAdmin && hasCompanyPerm('update');
    const canRemove = canReach && roleKey !== null && userId !== actorId && !protectedLastAdmin && hasCompanyPerm('delete');

    // Unauthorized sibling empresas remain strictly out of reach (Q3).
    if (!canReach || (roleKey === null && !canAdd)) return [];
    return [
      {
        companyId,
        companyName: company.name,
        roleKey,
        assignableRoles,
        canAdd,
        canUpdate,
        canRemove,
        protectedLastAdmin,
      },
    ];
  });
}

async function saveOrganizationPolicy(
  actorId: string,
  companyId: string,
  expectedRevision: number,
  grants: AuthorizationGrantRecord[],
  lang?: string,
  sourceRevision?: number
) {
  const t = getServerTexts(lang);
  assertObjectId(actorId, lang);
  assertObjectId(companyId, lang);
  await authorizePolicyManagement(actorId, companyId, lang);
  const { organizationId } = await ensureCompanyOrganization(companyId, lang);
  const current = await ensureOrganizationPolicy(organizationId);
  assertOrThrow(
    Number.isInteger(expectedRevision) && expectedRevision === current.revision,
    409,
    t.AUTHORIZATION_POLICY_CONFLICT
  );

  const roles = await AuthorizationRole.find(baseRolesForOrganization(organizationId))
    .select('key')
    .lean()
    .exec();
  const roleKeys = new Set(roles.map(role => role.key));
  const seen = new Set<string>();
  for (const item of grants) {
    const resource = AUTHORIZATION_CATALOG[item.resourceKey as AuthorizationResource];
    assertOrThrow(
      roleKeys.has(item.roleKey) &&
        Array.isArray(resource) &&
        resource.includes(item.actionKey as never),
      400,
      t.AUTHORIZATION_INVALID_INPUT
    );
    const key = permissionKey(item);
    const roleGrantKey = `${item.roleKey}:${key}`;
    assertOrThrow(!seen.has(roleGrantKey), 400, t.AUTHORIZATION_INVALID_INPUT);
    seen.add(roleGrantKey);
  }

  // Administrador grants are immutable/read-only (F3=A).
  const adminSubmitted = grants
    .filter(item => item.roleKey === 'admin')
    .map(permissionKey)
    .sort();
  const adminFixed = [...ADMIN_FIXED_GRANT_KEYS].sort();
  assertOrThrow(
    adminSubmitted.length === adminFixed.length &&
      adminSubmitted.every((value, idx) => value === adminFixed[idx]),
    403,
    t.AUTHORIZATION_PROTECTED_GRANT
  );

  const before = new Set(current.grants.map(item => `${item.roleKey}:${permissionKey(item)}`));
  const after = new Set(grants.map(item => `${item.roleKey}:${permissionKey(item)}`));
  const changes = [
    ...[...before]
      .filter(value => !after.has(value))
      .map((value, index) => ({
        id: `removed:${index}`,
        field: 'grant',
        before: value,
      })),
    ...[...after]
      .filter(value => !before.has(value))
      .map((value, index) => ({
        id: `added:${index}`,
        field: 'grant',
        after: value,
      })),
  ];
  if (changes.length === 0) {
    return getPolicyResponse(companyId, actorId, lang);
  }

  const allowedGrantKeys = new Set(
    (await allowedDelegablePermissions(actorId, organizationId)).map(permissionKey)
  );
  const allDelegable = changes.every(change => {
    const entry = 'after' in change ? change.after : change.before;
    const perm = entry.slice(entry.indexOf(':') + 1);
    return allowedGrantKeys.has(perm);
  });
  assertOrThrow(allDelegable, 403, t.AUTHORIZATION_PROTECTED_GRANT);

  const now = new Date();
  const nextRevision = expectedRevision + 1;
  const revision: AuthorizationPolicyRevisionRecord = {
    revision: nextRevision,
    grants,
    actorId,
    createdAt: now,
  };

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const result = await AuthorizationPolicy.updateOne(
        { organizationId, revision: expectedRevision },
        {
          $set: { grants, revision: nextRevision, updatedAt: now, updatedBy: actorId },
          $push: { history: { $each: [revision], $slice: -MAX_POLICY_HISTORY } },
        },
        { session }
      ).exec();
      assertOrThrow(result.modifiedCount === 1, 409, t.AUTHORIZATION_POLICY_CONFLICT);
      await Company.updateMany(
        { organizationId },
        { $inc: { authorizationRevision: 1 } },
        { session }
      ).exec();
      await bumpOrganizationAuthzRevision(organizationId, session);
    });
  } finally {
    await session.endSession();
  }

  await emitOrgWideCompanyLog(organizationId, (targetCompanyId, dataDbName) => ({
    companyId: targetCompanyId,
    ...(dataDbName ? { dataDbName } : {}),
    category: 'roles',
    actionCode: 'authorization.policy.updated',
    result: 'success',
    actor: { type: 'user', id: actorId },
    entity: { type: 'authorization_policy', id: String(nextRevision) },
    changes: [
      ...changes,
      ...(sourceRevision !== undefined
        ? [{ id: 'sourceRevision', field: 'sourceRevision', after: sourceRevision }]
        : []),
    ],
  }));
  return getPolicyResponse(companyId, actorId, lang);
}

export async function updatePolicy(
  actorId: string,
  companyId: string,
  expectedRevision: number,
  grants: AuthorizationGrantRecord[],
  lang?: string
) {
  return saveOrganizationPolicy(actorId, companyId, expectedRevision, grants, lang);
}

export async function restorePolicyRevision(
  actorId: string,
  companyId: string,
  sourceRevision: number,
  expectedRevision: number,
  lang?: string
) {
  await authorizePolicyManagement(actorId, companyId, lang);
  const { organizationId } = await ensureCompanyOrganization(companyId, lang);
  const policy = await ensureOrganizationPolicy(organizationId);
  assertOrThrow(
    policy.revision === expectedRevision,
    409,
    getServerTexts(lang).AUTHORIZATION_POLICY_CONFLICT
  );
  const source = policy.history.find(item => item.revision === sourceRevision);
  assertOrThrow(source, 404, getServerTexts(lang).AUTHORIZATION_REVISION_NOT_FOUND);

  // Filter out grants belonging to any base roles deleted after sourceRevision, and keep admin fixed.
  const activeRoles = await AuthorizationRole.find(baseRolesForOrganization(organizationId))
    .select('key')
    .lean()
    .exec();
  const activeRoleKeys = new Set(activeRoles.map(r => r.key));
  const sanitizedGrants = normalizePolicyGrants(
    source.grants.filter(g => g.roleKey !== 'admin' && activeRoleKeys.has(g.roleKey))
  );
  return saveOrganizationPolicy(actorId, companyId, expectedRevision, sanitizedGrants, lang, sourceRevision);
}

export async function listCompanyAssignments(companyId: string, lang?: string, actorId?: string) {
  assertObjectId(companyId, lang);
  const now = new Date();
  const [{ organizationId }, assignments, pendingInvitations] = await Promise.all([
    ensureCompanyOrganization(companyId, lang),
    AuthorizationAssignment.find({ companyId }).lean().exec(),
    PendingCompanyInvitation.find({ companyId, expiresAt: { $gt: now } })
      .select('_id email name roleKey')
      .lean<{ _id: Types.ObjectId; email: string; name: string; roleKey: string }[]>()
      .exec(),
  ]);
  const orgScopedCompanies = await Company.find({ organizationId })
    .select('_id name organizationId')
    .lean<{ _id: Types.ObjectId; name: string; organizationId?: Types.ObjectId }[]>()
    .exec();
  const roleKeys = [
    ...new Set([
      ...assignments.map(item => item.roleKey),
      ...pendingInvitations.map(item => item.roleKey),
    ]),
  ];
  const [users, roleDocs] = await Promise.all([
    User.find({ _id: { $in: assignments.map(item => item.userId) } })
      .select('name email emailVerified')
      .lean()
      .exec(),
    roleKeys.length
      ? AuthorizationRole.find({
          key: { $in: roleKeys },
          ...rolesForOrganization(organizationId, companyId),
        })
          .select('key name')
          .lean()
          .exec()
      : Promise.resolve([]),
  ]);

  let visibleCompanyIds = orgScopedCompanies.map(c => c._id);
  if (actorId) {
    assertObjectId(actorId, lang);
    const canSeeAllOrgCompanies = await hasOrganizationPermission(
      actorId,
      organizationId,
      'manage_other_companies'
    );
    if (!canSeeAllOrgCompanies) {
      const actorAssignments = visibleCompanyIds.length
        ? await AuthorizationAssignment.find({
            userId: actorId,
            companyId: { $in: visibleCompanyIds },
          })
            .select('companyId')
            .lean()
            .exec()
        : [];
      const actorCompanySet = new Set(actorAssignments.map(item => String(item.companyId)));
      visibleCompanyIds = orgScopedCompanies
        .filter(c => actorCompanySet.has(String(c._id)))
        .map(c => c._id);
    }
  }

  const membershipsByUser = await listManagedUserMemberships(
    assignments.map(item => String(item.userId)),
    visibleCompanyIds.map(id => String(id))
  );

  const usersById = new Map(users.map(user => [String(user._id), user]));
  const roleNamesByKey = new Map(roleDocs.map(role => [role.key, role.name]));
  const collator = new Intl.Collator('es', { sensitivity: 'base' });
  const assignedRows = assignments
    .flatMap(item => {
      const userId = String(item.userId);
      const user = usersById.get(userId);
      const roleName = roleNamesByKey.get(item.roleKey);
      return user
        ? [
            {
              userId,
              companyId: String(item.companyId),
              roleKey: item.roleKey,
              ...(roleName ? { roleName } : {}),
              name: user.name,
              email: user.email,
              emailVerified: user.emailVerified !== false,
              memberships: membershipsByUser.get(userId) ?? [],
            },
          ]
        : [];
    });
  const assignedEmails = new Set(assignedRows.map(row => row.email?.trim().toLowerCase()).filter(Boolean));
  const pendingRows = pendingInvitations
    .filter(inv => !assignedEmails.has(inv.email.trim().toLowerCase()))
    .map(inv => {
      const invitationId = String(inv._id);
      const roleName = roleNamesByKey.get(inv.roleKey);
      return {
        userId: invitationId,
        companyId,
        roleKey: inv.roleKey,
        ...(roleName ? { roleName } : {}),
        name: inv.name,
        email: inv.email,
        emailVerified: false,
        pendingInvitationId: invitationId,
        invitationStatus: 'pending' as const,
        memberships: [],
      };
    });
  return [...assignedRows, ...pendingRows]
    .sort((left, right) => {
      const byName = collator.compare(left.name ?? '', right.name ?? '');
      if (byName !== 0) return byName;
      const byEmail = collator.compare(left.email ?? '', right.email ?? '');
      if (byEmail !== 0) return byEmail;
      return left.userId.localeCompare(right.userId);
    });
}

export async function assertCanCreateCompanyUserInvitation(
  actorId: string,
  companyId: string,
  roleKey: string,
  lang?: string
) {
  const t = getServerTexts(lang);
  assertObjectId(actorId, lang);
  assertObjectId(companyId, lang);
  const { organizationId } = await ensureCompanyOrganization(companyId, lang);
  const allowed = await canActorReachCompanyAction(actorId, organizationId, companyId, 'create');
  assertOrThrow(allowed, 403, t.ERR_COMPANY_ACCESS_DENIED);
  const roleExists = await AuthorizationRole.exists({
    ...rolesForOrganization(organizationId, companyId),
    key: roleKey,
  });
  assertOrThrow(roleExists, 404, t.AUTHORIZATION_INVALID_INPUT);
}

async function persistCompanyUser(
  actorId: string,
  companyId: string,
  email: string,
  name: string,
  roleKey: string,
  lang: string | undefined,
  options?: { session: ClientSession; addEvent: AddCompanyLog; passwordHash: string }
) {
  const t = getServerTexts(lang);
  assertObjectId(actorId, lang);
  assertObjectId(companyId, lang);
  await assertCanCreateCompanyUserInvitation(actorId, companyId, roleKey, lang);
  const { organizationId } = await ensureCompanyOrganization(companyId, lang);

  const createInSession = async (session: ClientSession, addEvent: AddCompanyLog) => {
    const company = await Company.updateOne(
      { _id: companyId },
      { $inc: { authorizationRevision: 1 } },
      { session }
    ).exec();
    assertOrThrow(company.matchedCount, 404, t.AUTHORIZATION_INVALID_INPUT);
    await bumpOrganizationAuthzRevision(organizationId, session);
    const createdUser = options?.passwordHash
      ? await userService.createVerifiedInvitedUser(email, name, options.passwordHash, { session })
      : await userService.createInvitedUser(email, name, { session });
    await User.updateOne(
      { _id: createdUser._id },
      { $set: { organizationId: new Types.ObjectId(organizationId) } },
      { session }
    ).exec();
    await AuthorizationAssignment.create(
      [{ userId: createdUser._id, companyId, roleKey, actorId }],
      { session }
    );
    const userLabel = createdUser.name || createdUser.email;
    addEvent({
      companyId,
      category: 'users',
      actionCode: 'managed_user.created',
      result: 'success',
      actor: { type: 'user', id: actorId },
      entity: { type: 'managed_user', id: String(createdUser._id), label: userLabel },
    });
    addEvent(
      companyAssignmentLog({
        actorId,
        targetUserId: String(createdUser._id),
        targetUserLabel: userLabel,
        companyId,
        action: 'assign',
        newRoleKey: roleKey,
      })
    );
    return createdUser;
  };

  return options
    ? createInSession(options.session, options.addEvent)
    : runWithCompanyLogs(createInSession);
}

export async function createCompanyUser(
  actorId: string,
  companyId: string,
  email: string,
  name: string,
  roleKey: string,
  lang?: string
) {
  return persistCompanyUser(actorId, companyId, email, name, roleKey, lang);
}

export async function createVerifiedCompanyUser(
  actorId: string,
  companyId: string,
  email: string,
  name: string,
  roleKey: string,
  passwordHash: string,
  session: ClientSession,
  addEvent: AddCompanyLog,
  lang?: string
) {
  return persistCompanyUser(actorId, companyId, email, name, roleKey, lang, {
    session,
    addEvent,
    passwordHash,
  });
}

export async function setCompanyAssignment(
  actorId: string,
  companyId: string,
  userId: string,
  roleKey: string,
  lang?: string,
  expectedRoleKey?: string,
  relatedEventId?: string
) {
  const [assignment] = await writeCompanyAssignments(
    actorId,
    companyId,
    [userId],
    roleKey,
    'update',
    lang,
    expectedRoleKey,
    relatedEventId
  );
  return assignment;
}

export function assignCompanyUsers(
  actorId: string,
  companyId: string,
  userIds: string[],
  roleKey: string,
  lang?: string,
  relatedEventId?: string
) {
  return writeCompanyAssignments(
    actorId,
    companyId,
    userIds,
    roleKey,
    'assign',
    lang,
    undefined,
    relatedEventId
  );
}

async function writeCompanyAssignments(
  actorId: string,
  companyId: string,
  userIds: string[],
  roleKey: string,
  mode: 'assign' | 'update',
  lang?: string,
  expectedRoleKey?: string,
  relatedEventId?: string
) {
  const t = getServerTexts(lang);
  assertObjectId(actorId, lang);
  assertObjectId(companyId, lang);
  for (const userId of userIds) assertObjectId(userId, lang);
  const ids = userIds.map(id => new Types.ObjectId(id).toHexString());
  assertOrThrow(ids.length > 0 && new Set(ids).size === ids.length, 400, t.AUTHORIZATION_INVALID_INPUT);

  const { organizationId } = await ensureCompanyOrganization(companyId, lang);
  const allowed = await canActorReachCompanyAction(actorId, organizationId, companyId, mode);
  assertOrThrow(allowed, 403, t.ERR_COMPANY_ACCESS_DENIED);

  const includesActor = ids.includes(new Types.ObjectId(actorId).toHexString());
  const actorAssignedInTarget = includesActor
    ? Boolean(await AuthorizationAssignment.exists({ userId: actorId, companyId }))
    : false;
  // Self-linking into an unassigned reachable sibling empresa is allowed; self role demotion/change is blocked.
  const canSelfAssign = mode === 'assign' && !actorAssignedInTarget;
  assertOrThrow(!includesActor || canSelfAssign, 403, t.AUTHORIZATION_ADMIN_ROLE_MANAGE_RESTRICTED);

  await runWithCompanyLogs(async (session, addEvent) => {
    const company = await Company.updateOne(
      { _id: companyId },
      { $inc: { authorizationRevision: 1 } },
      { session }
    ).exec();
    assertOrThrow(company.matchedCount, 404, t.AUTHORIZATION_INVALID_INPUT);

    const roleExists = await AuthorizationRole.exists({
      ...rolesForOrganization(organizationId, companyId),
      key: roleKey,
    })
      .session(session)
      .exec();
    assertOrThrow(roleExists, 404, t.AUTHORIZATION_INVALID_INPUT);

    const current = await AuthorizationAssignment.find({ userId: { $in: ids }, companyId })
      .session(session)
      .lean()
      .exec();
    if (mode === 'assign') {
      assertOrThrow(current.length === 0, 409, t.AUTHORIZATION_ALREADY_ASSIGNED);
    } else {
      assertOrThrow(current.length === ids.length, 404, t.AUTHORIZATION_ASSIGNMENT_NOT_FOUND);
      if (expectedRoleKey !== undefined) {
        assertOrThrow(
          current.every(item => item.roleKey === expectedRoleKey),
          409,
          t.AUTHORIZATION_ASSIGNMENT_CONFLICT
        );
      }
      assertOrThrow(
        current.every(item => !item.userId.equals(actorId)),
        403,
        t.AUTHORIZATION_ADMIN_ROLE_MANAGE_RESTRICTED
      );
    }

    const targetUsers = await User.find({ _id: { $in: ids } })
      .select('name email')
      .session(session)
      .lean<{ _id: Types.ObjectId; name?: string; email?: string }[]>()
      .exec();
    assertOrThrow(targetUsers.length === ids.length, 404, t.AUTHORIZATION_INVALID_INPUT);
    const targetLabelById = new Map(
      targetUsers.map(u => [String(u._id), u.name?.trim() || u.email?.trim()])
    );

    // Keep assign strictly scoped to users already inside the Compañía (zero cross-Compañía ID probing).
    if (mode === 'assign') {
      const orgCompanyDocs = await Company.find({ organizationId })
        .select('_id')
        .session(session)
        .lean()
        .exec();
      const orgCompanyIds = orgCompanyDocs.map(c => c._id);
      const orgUsers = await User.find({ _id: { $in: ids }, organizationId })
        .select('_id')
        .session(session)
        .lean()
        .exec();
      const scopedOrgUserIds = await resolveScopedOrganizationUserIds(orgCompanyIds, ids, session);
      const allowedTargetIds = new Set([
        ...orgUsers.map(u => String(u._id)),
        ...scopedOrgUserIds,
      ]);
      assertOrThrow(
        ids.every(id => allowedTargetIds.has(id)),
        404,
        t.AUTHORIZATION_USER_NOT_FOUND
      );
      await ensureUsersOrganizationIfExclusive(ids, organizationId, orgCompanyIds, session);
    }

    // Sole hard safety invariant (Q4): every empresa must keep >= 1 Administrador.
    const adminsRemoved =
      roleKey === 'admin' ? 0 : current.filter(item => item.roleKey === 'admin').length;
    if (adminsRemoved > 0) {
      const adminCount = await AuthorizationAssignment.countDocuments({
        companyId,
        roleKey: 'admin',
      }).session(session);
      assertOrThrow(adminCount > adminsRemoved, 409, t.AUTHORIZATION_LAST_ADMIN);
    }

    const previousRoles = new Map(current.map(item => [String(item.userId), item.roleKey]));
    const changedIds = ids.filter(userId => previousRoles.get(userId) !== roleKey);
    if (!changedIds.length) return;
    await bumpOrganizationAuthzRevision(organizationId, session);
    if (mode === 'assign') {
      await AuthorizationAssignment.insertMany(
        changedIds.map(userId => ({ userId, companyId, roleKey, actorId })),
        { session }
      );
    } else {
      await AuthorizationAssignment.updateMany(
        { userId: { $in: changedIds }, companyId },
        { $set: { roleKey, actorId, updatedAt: new Date() } },
        { session, runValidators: true }
      );
    }
    for (const userId of changedIds) {
      const oldRoleKey = previousRoles.get(userId);
      await AuthorizationAssignmentAudit.create(
        [
          {
            actorId,
            targetUserId: userId,
            companyId,
            action: mode === 'update' ? 'change' : 'assign',
            ...(oldRoleKey !== undefined ? { oldRoleKey } : {}),
            newRoleKey: roleKey,
          },
        ],
        { session }
      );
      addEvent(
        companyAssignmentLog({
          actorId,
          targetUserId: userId,
          targetUserLabel: targetLabelById.get(userId),
          companyId,
          action: mode === 'update' ? 'change' : 'assign',
          ...(oldRoleKey !== undefined ? { oldRoleKey } : {}),
          newRoleKey: roleKey,
          ...(relatedEventId ? { relatedEventId } : {}),
        })
      );
    }
  });
  return ids.map(userId => ({ userId, companyId, roleKey }));
}

export async function removeCompanyAssignment(
  actorId: string,
  companyId: string,
  userId: string,
  lang?: string,
  expectedRoleKey?: string,
  relatedEventId?: string
) {
  const t = getServerTexts(lang);
  assertObjectId(actorId, lang);
  assertObjectId(companyId, lang);
  assertObjectId(userId, lang);
  const { organizationId } = await ensureCompanyOrganization(companyId, lang);
  const allowed = await canActorReachCompanyAction(actorId, organizationId, companyId, 'delete');
  assertOrThrow(allowed, 403, t.ERR_COMPANY_ACCESS_DENIED);
  assertOrThrow(userId !== actorId, 403, t.AUTHORIZATION_ADMIN_ROLE_MANAGE_RESTRICTED);

  await runWithCompanyLogs(async (session, addEvent) => {
    await Company.updateOne(
      { _id: companyId },
      { $inc: { authorizationRevision: 1 } },
      { session }
    ).exec();
    const current = await AuthorizationAssignment.findOne({ userId, companyId })
      .session(session)
      .exec();
    assertOrThrow(current, 404, t.AUTHORIZATION_ASSIGNMENT_NOT_FOUND);
    if (expectedRoleKey !== undefined) {
      assertOrThrow(current.roleKey === expectedRoleKey, 409, t.AUTHORIZATION_ASSIGNMENT_CONFLICT);
    }
    // Sole hard safety invariant (Q4): every empresa must keep >= 1 Administrador.
    if (current.roleKey === 'admin') {
      const adminCount = await AuthorizationAssignment.countDocuments({
        companyId,
        roleKey: 'admin',
      }).session(session);
      assertOrThrow(adminCount > 1, 409, t.AUTHORIZATION_LAST_ADMIN);
    }
    await bumpOrganizationAuthzRevision(organizationId, session);
    const targetUserDoc = await User.findById(userId)
      .select('name email organizationId')
      .session(session)
      .lean<{ name?: string; email?: string; organizationId?: Types.ObjectId } | null>()
      .exec();
    const targetUserLabel = targetUserDoc?.name?.trim() || targetUserDoc?.email?.trim();
    if (!targetUserDoc?.organizationId) {
      const orgCompanyDocs = await Company.find({ organizationId })
        .select('_id')
        .session(session)
        .lean<{ _id: Types.ObjectId }[]>()
        .exec();
      await ensureUsersOrganizationIfExclusive(
        [userId],
        organizationId,
        orgCompanyDocs.map(c => c._id),
        session
      );
    }
    await AuthorizationAssignment.deleteOne({ userId, companyId }, { session }).exec();
    await AuthorizationAssignmentAudit.create(
      [
        {
          actorId,
          targetUserId: userId,
          companyId,
          action: 'revoke',
          oldRoleKey: current.roleKey,
        },
      ],
      { session }
    );
    addEvent(
      companyAssignmentLog({
        actorId,
        targetUserId: userId,
        targetUserLabel,
        companyId,
        action: 'revoke',
        oldRoleKey: current.roleKey,
        ...(relatedEventId ? { relatedEventId } : {}),
      })
    );
  });
}

export async function revokeCompanyInvitation(
  actorId: string,
  invitationId: string,
  lang?: string,
  scopedCompanyId?: string
) {
  const t = getServerTexts(lang);
  assertObjectId(actorId, lang);
  assertObjectId(invitationId, lang);
  const invitation = await PendingCompanyInvitation.findById(invitationId)
    .select('_id companyId email name roleKey expiresAt')
    .lean<{ _id: Types.ObjectId; companyId: Types.ObjectId; email: string; name: string; roleKey: string; expiresAt: Date } | null>()
    .exec();
  assertOrThrow(invitation && invitation.expiresAt > new Date(), 404, t.AUTHORIZATION_INVITATION_NOT_FOUND);
  const invCompanyId = String(invitation.companyId);
  assertOrThrow(!scopedCompanyId || scopedCompanyId === invCompanyId, 403, t.ERR_COMPANY_ACCESS_DENIED);
  const { organizationId } = await ensureCompanyOrganization(invCompanyId, lang);
  const allowed = await canActorReachCompanyAction(actorId, organizationId, invCompanyId, 'delete');
  assertOrThrow(allowed, 403, t.ERR_COMPANY_ACCESS_DENIED);

  await runWithCompanyLogs(async (session, addEvent) => {
    const removed = await PendingCompanyInvitation.findOneAndDelete(
      { _id: invitation._id },
      { session }
    )
      .lean()
      .exec();
    assertOrThrow(removed, 404, t.AUTHORIZATION_INVITATION_NOT_FOUND);
    await Company.updateOne(
      { _id: invitation.companyId },
      { $inc: { authorizationRevision: 1 } },
      { session }
    ).exec();
    await bumpOrganizationAuthzRevision(organizationId, session);
    addEvent({
      companyId: invCompanyId,
      category: 'users',
      actionCode: 'managed_user.invitation.revoked',
      result: 'success',
      actor: { type: 'user', id: actorId },
      entity: {
        type: 'managed_user',
        id: invitationId,
        label: invitation.name?.trim() || invitation.email?.trim(),
      },
      changes: [
        { id: 'email', field: 'email', before: invitation.email },
        ...(invitation.name ? [{ id: 'name', field: 'name', before: invitation.name }] : []),
      ],
    });
  });
}

export async function deleteManagedUser(
  actorId: string,
  userId: string,
  lang?: string,
  scopedCompanyId?: string
) {
  const t = getServerTexts(lang);
  assertObjectId(actorId, lang);
  assertObjectId(userId, lang);
  let allowedOrgIds: Set<string>;
  let scopedOrgId: string | undefined;
  if (scopedCompanyId) {
    const { organizationId } = await ensureCompanyOrganization(scopedCompanyId, lang);
    assertOrThrow(
      await canActorReachCompanyAction(actorId, organizationId, scopedCompanyId, 'delete'),
      403,
      t.ERR_COMPANY_ACCESS_DENIED
    );
    scopedOrgId = organizationId;
    allowedOrgIds = new Set([organizationId]);
  } else {
    allowedOrgIds = await resolveActorOrganizationIdsWithPermission(actorId, 'manage_users');
    assertOrThrow(allowedOrgIds.size > 0, 403, t.ERR_COMPANY_ACCESS_DENIED);
  }
  assertOrThrow(actorId !== userId, 403, t.AUTHORIZATION_USER_DELETE_SELF);

  await runWithCompanyLogs(async (session, addEvent) => {
    const target = await User.findById(userId)
      .select('_id name email organizationId')
      .session(session)
      .lean<{ _id: Types.ObjectId; name?: string; email?: string; organizationId?: Types.ObjectId } | null>()
      .exec();
    assertOrThrow(target, 404, t.AUTHORIZATION_USER_NOT_FOUND);
    const targetLabel = target.name?.trim() || target.email?.trim();

    const assignments = await AuthorizationAssignment.find({ userId })
      .select('companyId roleKey')
      .session(session)
      .lean()
      .exec();

    // Exclusive-organization guard: multi-Compañía users cannot be globally deleted from one Compañía.
    const targetOrgId = target.organizationId ? String(target.organizationId) : undefined;
    const assignedCompanies =
      assignments.length > 0
        ? await Company.find({ _id: { $in: assignments.map(a => a.companyId) } })
            .select('_id organizationId')
            .session(session)
            .lean<{ _id: Types.ObjectId; organizationId?: Types.ObjectId }[]>()
            .exec()
        : [];
    const hasExternalAssignment = assignedCompanies.some(
      c => !c.organizationId || !allowedOrgIds.has(String(c.organizationId))
    );
    let legacyOrgId: string | undefined;
    if (targetOrgId === undefined && assignments.length === 0) {
      const allowedCompanies = await Company.find({ organizationId: { $in: [...allowedOrgIds] } })
        .select('_id organizationId')
        .session(session)
        .lean<{ _id: Types.ObjectId; organizationId?: Types.ObjectId }[]>()
        .exec();
      const allowedCompanyIds = allowedCompanies.map(c => c._id);
      const legacyMemberIds = await resolveScopedOrganizationUserIds(allowedCompanyIds, [userId], session);
      if (legacyMemberIds.includes(userId)) {
        if (scopedOrgId) {
          legacyOrgId = scopedOrgId;
        } else if (allowedOrgIds.size === 1) {
          legacyOrgId = [...allowedOrgIds][0];
        } else {
          const matchedAudit = await AuthorizationAssignmentAudit.findOne({
            targetUserId: userId,
            companyId: { $in: allowedCompanyIds },
          })
            .sort({ createdAt: -1 })
            .select('companyId')
            .session(session)
            .lean<{ companyId: Types.ObjectId } | null>()
            .exec();
          const targetLegacyCompanyIds = new Set(
            (((target as unknown as { companyIds?: Types.ObjectId[] }).companyIds) ?? []).map(String)
          );
          const matchedCompany = matchedAudit
            ? allowedCompanies.find(c => String(c._id) === String(matchedAudit.companyId))
            : allowedCompanies.find(c => targetLegacyCompanyIds.has(String(c._id)));
          legacyOrgId = matchedCompany?.organizationId ? String(matchedCompany.organizationId) : undefined;
        }
      }
    }
    const belongsToAllowedOrg =
      (targetOrgId !== undefined && allowedOrgIds.has(targetOrgId)) ||
      (assignedCompanies.length > 0 && !hasExternalAssignment) ||
      legacyOrgId !== undefined;
    const foreignPrimaryOrg = targetOrgId !== undefined && !allowedOrgIds.has(targetOrgId);
    assertOrThrow(
      belongsToAllowedOrg && !hasExternalAssignment && !foreignPrimaryOrg,
      403,
      t.ERR_COMPANY_ACCESS_DENIED
    );

    // Every assigned empresa (or org when zero assignments) must be reachable for 'delete' (VULN-03).
    const companyOrgMap = new Map(assignedCompanies.map(c => [String(c._id), String(c.organizationId ?? '')]));
    if (assignments.length > 0) {
      for (const assignment of assignments) {
        const cid = String(assignment.companyId);
        const orgIdForCompany = companyOrgMap.get(cid) || scopedOrgId || targetOrgId || '';
        assertOrThrow(
          Boolean(orgIdForCompany) && (await canActorReachCompanyAction(actorId, orgIdForCompany, cid, 'delete')),
          403,
          t.ERR_COMPANY_ACCESS_DENIED
        );
      }
    } else {
      const zeroAssignmentOrgId = scopedOrgId ?? targetOrgId ?? legacyOrgId;
      assertOrThrow(Boolean(zeroAssignmentOrgId), 403, t.ERR_COMPANY_ACCESS_DENIED);
      const [owner, canManageOther, canDirectDelete] = await Promise.all([
        isOrganizationOwner(actorId, zeroAssignmentOrgId!),
        hasOrganizationPermission(actorId, zeroAssignmentOrgId!, 'manage_other_companies'),
        scopedCompanyId
          ? hasCompanyPermission(actorId, scopedCompanyId, 'company_membership', 'delete')
          : Promise.resolve(false),
      ]);
      assertOrThrow(owner || canManageOther || canDirectDelete, 403, t.ERR_COMPANY_ACCESS_DENIED);
    }

    const adminAssignments = assignments.filter(assignment => assignment.roleKey === 'admin');
    for (const assignment of adminAssignments) {
      const adminCount = await AuthorizationAssignment.countDocuments({
        companyId: assignment.companyId,
        roleKey: 'admin',
      }).session(session);
      assertOrThrow(adminCount > 1, 409, t.AUTHORIZATION_USER_LAST_ADMIN);
    }

    const companyIds = assignments.map(assignment => assignment.companyId);
    const affectedOrgIds = new Set<string>([
      ...(targetOrgId ? [targetOrgId] : []),
      ...(scopedOrgId ? [scopedOrgId] : []),
      ...(legacyOrgId ? [legacyOrgId] : []),
      ...assignedCompanies.map(c => String(c.organizationId ?? '')).filter(Boolean),
    ]);
    for (const orgId of affectedOrgIds) {
      await bumpOrganizationAuthzRevision(orgId, session);
    }

    if (companyIds.length > 0) {
      await Company.updateMany(
        { _id: { $in: companyIds } },
        { $inc: { authorizationRevision: 1 } },
        { session }
      ).exec();
      for (const assignment of assignments) {
        addEvent(
          companyAssignmentLog({
            actorId,
            targetUserId: userId,
            targetUserLabel: targetLabel,
            companyId: String(assignment.companyId),
            action: 'revoke',
            oldRoleKey: assignment.roleKey,
          })
        );
      }
      await AuthorizationAssignment.deleteMany({ userId }, { session }).exec();
    }

    await UserViewPreference.deleteMany({ userId }, { session }).exec();
    const deleted = await User.findByIdAndDelete(userId, { session }).exec();
    assertOrThrow(deleted, 404, t.AUTHORIZATION_USER_NOT_FOUND);
    const logCompanyIds = new Set<string>(companyIds.map(String));
    if (scopedCompanyId) logCompanyIds.add(scopedCompanyId);
    const fallbackLogOrgId = scopedOrgId ?? targetOrgId ?? legacyOrgId;
    if (logCompanyIds.size === 0 && fallbackLogOrgId) {
      const orgCompanies = await Company.find({ organizationId: fallbackLogOrgId })
        .select('_id')
        .session(session)
        .lean()
        .exec();
      for (const company of orgCompanies) logCompanyIds.add(String(company._id));
    }
    const eventId = randomUUID();
    for (const companyId of logCompanyIds) {
      addEvent({
        eventId,
        companyId,
        category: 'users',
        actionCode: 'managed_user.deleted',
        result: 'success',
        actor: { type: 'user', id: actorId },
        entity: {
          type: 'managed_user',
          id: userId,
          ...(targetLabel ? { label: targetLabel } : {}),
        },
        changes: [
          ...(target.name ? [{ id: 'name', field: 'name', before: target.name }] : []),
          ...(target.email ? [{ id: 'email', field: 'email', before: target.email }] : []),
        ],
      });
    }
  });
}

export async function assignInitialCompanyAdmin(
  actorId: string,
  companyId: string,
  lang?: string,
  session?: ClientSession,
  addEvent?: AddCompanyLog
) {
  if (session && addEvent) {
    await requireCanCreateCompany(actorId, lang, companyId, session);
    const companyDoc = await Company.findById(companyId)
      .select('organizationId')
      .session(session)
      .lean<{ organizationId?: Types.ObjectId } | null>()
      .exec();
    let organizationId = companyDoc?.organizationId ? String(companyDoc.organizationId) : undefined;
    if (!organizationId) {
      organizationId = await resolveOrCreateActorOrganization(actorId);
      await Company.updateOne({ _id: companyId }, { $set: { organizationId } }, { session }).exec();
    }
    await seedOrganizationRoles(organizationId, session);
    await ensureOrganizationPolicy(organizationId, session);
    const orgCompanyDocs = await Company.find({ organizationId })
      .select('_id')
      .session(session)
      .lean<{ _id: Types.ObjectId }[]>()
      .exec();
    await ensureUsersOrganizationIfExclusive(
      [actorId],
      organizationId,
      orgCompanyDocs.map(c => c._id),
      session
    );
    const role = await AuthorizationRole.findOne({ organizationId, key: 'admin', active: true })
      .session(session)
      .lean()
      .exec();
    assertOrThrow(role, 503, getServerTexts(lang).AUTHORIZATION_POLICY_UNAVAILABLE);
    const existing = await AuthorizationAssignment.findOne({ userId: actorId, companyId })
      .session(session)
      .lean()
      .exec();
    if (existing) return existing;
    await AuthorizationAssignment.updateOne(
      { userId: actorId, companyId },
      { $setOnInsert: { userId: actorId, companyId, roleKey: role.key, actorId } },
      { upsert: true, session }
    ).exec();
    addEvent(
      companyAssignmentLog({
        actorId,
        targetUserId: actorId,
        companyId,
        action: 'assign',
        newRoleKey: role.key,
      })
    );
    return { userId: actorId, companyId, roleKey: role.key };
  }

  let result: { userId: string; companyId: string; roleKey: string } = {
    userId: actorId,
    companyId,
    roleKey: 'admin',
  };
  await runWithCompanyLogs(async (txSession, txAddEvent) => {
    const companyDoc = await Company.findById(companyId)
      .select('organizationId')
      .session(txSession)
      .lean<{ organizationId?: Types.ObjectId } | null>()
      .exec();
    assertOrThrow(companyDoc, 404, getServerTexts(lang).ERR_COMPANY_NOT_FOUND);
    let organizationId = companyDoc.organizationId ? String(companyDoc.organizationId) : undefined;
    if (!organizationId) {
      organizationId = await resolveOrCreateActorOrganization(actorId);
      await Company.updateOne({ _id: companyId }, { $set: { organizationId } }, { session: txSession }).exec();
    }
    await seedOrganizationRoles(organizationId, txSession);
    await ensureOrganizationPolicy(organizationId, txSession);
    const orgCompanyDocs = await Company.find({ organizationId })
      .select('_id')
      .session(txSession)
      .lean<{ _id: Types.ObjectId }[]>()
      .exec();
    await ensureUsersOrganizationIfExclusive(
      [actorId],
      organizationId,
      orgCompanyDocs.map(c => c._id),
      txSession
    );
    const role = await AuthorizationRole.findOne({ organizationId, key: 'admin', active: true })
      .session(txSession)
      .lean()
      .exec();
    assertOrThrow(role, 503, getServerTexts(lang).AUTHORIZATION_POLICY_UNAVAILABLE);
    const existing = await AuthorizationAssignment.findOne({ userId: actorId, companyId })
      .session(txSession)
      .lean()
      .exec();
    if (existing) {
      result = { userId: actorId, companyId, roleKey: existing.roleKey };
      return;
    }
    await AuthorizationAssignment.updateOne(
      { userId: actorId, companyId },
      { $setOnInsert: { userId: actorId, companyId, roleKey: role.key, actorId } },
      { upsert: true, session: txSession }
    ).exec();
    txAddEvent(
      companyAssignmentLog({
        actorId,
        targetUserId: actorId,
        companyId,
        action: 'assign',
        newRoleKey: role.key,
      })
    );
    result = { userId: actorId, companyId, roleKey: role.key };
  });
  return result;
}
