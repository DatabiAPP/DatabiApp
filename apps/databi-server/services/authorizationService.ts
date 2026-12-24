import { LOG_CATEGORY_PERMISSION } from '@ikxvxn/databi-sharedtypes';
import mongoose, { Types, type ClientSession } from 'mongoose';
import {
  AuthorizationAssignment,
  AuthorizationAssignmentAudit,
  AuthorizationRole,
  PlatformAdmin,
  getCompanyAuthorizationPolicyModel,
  type AuthorizationGrantRecord,
  type AuthorizationPolicyRevisionRecord,
  type PlatformCapability,
  type IAuthorizationRole,
} from '../models/authorizationModels.js';
import { Company } from '../models/companyModel.js';
import { User } from '../models/userModel.js';
import { UserViewPreference } from '../models/userViewPreferenceModel.js';
import * as userService from './userService.js';
import { companyAssignmentLog, recordCommittedCompanyLog, runWithCompanyLogs, type AddCompanyLog } from './logService.js';
import { defaultTenantDbName, getTenantConnection } from '../utils/tenantConnection.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';
import type {
  AccountMembershipSummary,
  CompanyPermissionsResponse,
} from '@ikxvxn/databi-sharedtypes';

export const AUTHORIZATION_CATALOG = {
  report: ['read', 'run', 'export'],
  report_template: ['read', 'create', 'update', 'delete'],
  report_snapshot: ['read', 'create', 'download', 'delete'],
  data_viewer: ['read', 'download', 'update'],
  virtual_parameter: ['read', 'create', 'update', 'delete'],
  data_source: ['read', 'create', 'update', 'delete', 'sync'],
  company_settings: ['read', 'update', 'delete', 'manage'],
  company_membership: ['read', 'create', 'update', 'delete', 'assign', 'manage'],
  log: [
    ...Object.values(LOG_CATEGORY_PERMISSION),
    'read_detail', 'read_traces', 'read_resource_names', 'read_retention',
    'configure_retention', 'restore',
  ],
} as const;

type AuthorizationResource = keyof typeof AUTHORIZATION_CATALOG;
type AuthorizationAction = (typeof AUTHORIZATION_CATALOG)[AuthorizationResource][number];
type CatalogPermission = {
  [Resource in AuthorizationResource]: {
    resource: Resource;
    action: (typeof AUTHORIZATION_CATALOG)[Resource][number];
  };
}[AuthorizationResource];

const INITIAL_ROLES = [
  { key: 'admin', name: 'Admin', hierarchyLevel: 4 },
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
    .filter(resource =>
      resource !== 'company_settings' &&
      (AUTHORIZATION_CATALOG[resource] as readonly string[]).includes('read')
    )
    .map(resource => grant(role, resource, 'read'));

type RoleLevel = { key: string; hierarchyLevel: number };

function getHighestRoleLevel(roles: RoleLevel[]) {
  return Math.max(...roles.map(role => role.hierarchyLevel), 0);
}

function canManageRoleLevel(actorLevel: number | undefined, targetLevel: number | undefined, highestLevel: number) {
  return actorLevel !== undefined && targetLevel !== undefined &&
    (actorLevel > targetLevel || (actorLevel === highestLevel && targetLevel === highestLevel));
}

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

const INITIAL_GRANTS: AuthorizationGrantRecord[] = [
  ...readRunExport('admin', 'report'),
  ...allTemplates('admin'),
  ...all('admin', 'virtual_parameter'),
  ...all('admin', 'data_source'),
  ...all('admin', 'company_settings'),
  ...all('admin', 'company_membership'),
  grant('admin', 'log', 'read_advanced_activity'),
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

const POLICY_ID = 'active';
const globalRoles = { active: true, companyId: null } as const;
const rolesForCompany = (companyId: string) => ({
  active: true,
  $or: [{ companyId: null }, { companyId }],
});

type PermissionPair = { resourceKey: string; actionKey: string };
const permissionKey = ({ resourceKey, actionKey }: PermissionPair) => `${resourceKey}:${actionKey}`;

function delegablePermissions(grants: readonly AuthorizationGrantRecord[]) {
  return grants.filter(({ roleKey, resourceKey, actionKey }) =>
    roleKey === 'admin' &&
    (resourceKey !== 'company_membership' || actionKey === 'read') &&
    (resourceKey !== 'company_settings' || actionKey === 'read') &&
    isCatalogPermission({ resource: resourceKey, action: actionKey })
  );
}

function rolePermissions(
  role: Pick<IAuthorizationRole, 'companyId' | 'permissions' | 'key'>,
  grants: readonly AuthorizationGrantRecord[]
): PermissionPair[] {
  const allowed = role.companyId
    ? new Set(delegablePermissions(grants).map(permissionKey))
    : null;
  return allowed
    ? (role.permissions ?? []).filter(permission => allowed.has(permissionKey(permission)))
    : grants.filter(item => item.roleKey === role.key);
}
const MAX_POLICY_HISTORY = 50;
const LOCKED_RESOURCES = new Set(['company_settings']);

const authorizationRoleSeeds = new Map<string, Promise<void>>();

async function ensureAuthorizationRoles(): Promise<void> {
  const database = mongoose.connection.name;
  let seed = authorizationRoleSeeds.get(database);
  if (!seed) {
    seed = Promise.all(
      INITIAL_ROLES.map(role =>
        AuthorizationRole.updateOne(
          { key: role.key },
          { $set: { hierarchyLevel: role.hierarchyLevel }, $setOnInsert: { key: role.key, name: role.name } },
          { upsert: true }
        )
      )
    )
      .then(() =>
        AuthorizationRole.updateOne(
          { key: 'client', name: 'Empresa' },
          { $set: { name: 'Empresario' } }
        ).exec()
      )
      .then(() => undefined);
    authorizationRoleSeeds.set(database, seed);
  }

  try {
    await seed;
  } catch (error) {
    if (authorizationRoleSeeds.get(database) === seed) {
      authorizationRoleSeeds.delete(database);
    }
    throw error;
  }
}

async function getCompanyPolicyModel(companyId: string, lang?: string) {
  assertObjectId(companyId, lang);
  const company = await Company.findById(companyId).select('dataDbName').lean().exec();
  assertOrThrow(company, 404, getServerTexts(lang).ERR_COMPANY_NOT_FOUND);
  const connection = getTenantConnection(company.dataDbName || defaultTenantDbName(companyId));
  return getCompanyAuthorizationPolicyModel(connection);
}

async function ensureCompanyPolicy(
  companyId: string,
  policyModel: ReturnType<typeof getCompanyAuthorizationPolicyModel>
) {
  const now = new Date();
  const initialRevision: AuthorizationPolicyRevisionRecord = {
    revision: 1,
    grants: INITIAL_GRANTS,
    actorId: 'system',
    createdAt: now,
  };
  return policyModel.findOneAndUpdate(
    { _id: POLICY_ID, companyId },
    {
      $setOnInsert: {
        companyId,
        revision: 1,
        grants: INITIAL_GRANTS,
        history: [initialRevision],
        updatedAt: now,
        updatedBy: 'system',
      },
    },
    { upsert: true, new: true }
  ).lean().exec();
}

async function getActivePolicyFromModel(
  companyId: string,
  policyModel: ReturnType<typeof getCompanyAuthorizationPolicyModel>,
  lang?: string
) {
  const filter = { _id: POLICY_ID, companyId };
  const policy = await policyModel.findOne(filter).lean().exec()
    ?? await ensureCompanyPolicy(companyId, policyModel);
  assertOrThrow(policy, 503, getServerTexts(lang).AUTHORIZATION_POLICY_UNAVAILABLE);
  return policy;
}

function assertObjectId(value: string, lang?: string): asserts value is string {
  assertOrThrow(
    Types.ObjectId.isValid(value),
    400,
    getServerTexts(lang).AUTHORIZATION_INVALID_INPUT
  );
}

export async function getActivePolicy(companyId: string, lang?: string) {
  await ensureAuthorizationRoles();
  const policyModel = await getCompanyPolicyModel(companyId, lang);
  return getActivePolicyFromModel(companyId, policyModel, lang);
}

export async function getPolicyResponse(companyId: string) {
  const [policy, roles] = await Promise.all([
    getActivePolicy(companyId),
    AuthorizationRole.find(rolesForCompany(companyId)).sort({ hierarchyLevel: -1 }).lean().exec(),
  ]);
  return {
    companyId,
    revision: policy.revision,
    roles: roles.map(({ key, name, hierarchyLevel }) => ({ key, name, hierarchyLevel })),
    catalog: Object.entries(AUTHORIZATION_CATALOG).map(([resourceKey, actions]) => ({
      resourceKey: resourceKey as AuthorizationResource,
      actions: [...actions] as AuthorizationAction[],
    })),
    grants: policy.grants,
    history: policy.history
      .slice()
      .sort((a, b) => b.revision - a.revision)
      .map(item => ({
        revision: item.revision,
        grants: item.grants,
        actorId: item.actorId,
        createdAt: item.createdAt.toISOString(),
      })),
  };
}

export async function listCompanyRoles(companyId: string) {
  await ensureAuthorizationRoles();
  return AuthorizationRole.find(rolesForCompany(companyId))
    .select('key name hierarchyLevel companyId permissions')
    .sort({ hierarchyLevel: -1, name: 1 }).lean().exec()
    .then(roles => roles.map(({ key, name, hierarchyLevel, companyId, permissions }) => ({
      key, name, hierarchyLevel, ...(companyId ? { permissions: permissions ?? [] } : {}),
    })));
}

export async function requireCompanyRoleAdmin(actorId: string, companyId: string, lang?: string) {
  await requireCompanyPermission(actorId, companyId, 'company_membership', 'update', lang);
  const assignment = await AuthorizationAssignment.exists({
    userId: actorId, companyId, roleKey: 'admin',
  });
  assertOrThrow(assignment, 403, getServerTexts(lang).ERR_COMPANY_ACCESS_DENIED);
}

export async function listDelegableCompanyPermissions(actorId: string, companyId: string, lang?: string) {
  await requireCompanyRoleAdmin(actorId, companyId, lang);
  const policy = await getActivePolicy(companyId, lang);
  return delegablePermissions(policy.grants).map(({ resourceKey, actionKey }) => ({
    resourceKey, actionKey,
  }));
}

function validateCompanyRolePermissions(
  permissions: PermissionPair[],
  grants: AuthorizationGrantRecord[],
  lang?: string
) {
  const allowed = new Set(delegablePermissions(grants).map(permissionKey));
  const requested = new Set(permissions.map(permissionKey));
  assertOrThrow(
    requested.size > 0 && requested.size === permissions.length &&
      [...requested].every(permission => allowed.has(permission)),
    400,
    getServerTexts(lang).AUTHORIZATION_INVALID_INPUT
  );
}

async function writeCustomCompanyRole(
  actorId: string,
  companyId: string,
  lang: string | undefined,
  write: (session: ClientSession, grants: AuthorizationGrantRecord[]) => Promise<void>
) {
  await requireCompanyRoleAdmin(actorId, companyId, lang);
  const t = getServerTexts(lang);
  const policyModel = await getCompanyPolicyModel(companyId, lang);
  await getActivePolicyFromModel(companyId, policyModel, lang);
  const transactionalPolicyModel = getCompanyAuthorizationPolicyModel(
    mongoose.connection.useDb(policyModel.db.name, { useCache: true })
  );
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const company = await Company.updateOne(
        { _id: companyId }, { $inc: { authorizationRevision: 1 } }, { session }
      ).exec();
      assertOrThrow(company.matchedCount, 404, t.ERR_COMPANY_NOT_FOUND);
      assertOrThrow(await AuthorizationAssignment.exists({
        userId: actorId, companyId, roleKey: 'admin',
      }).session(session), 403, t.ERR_COMPANY_ACCESS_DENIED);
      const policy = await transactionalPolicyModel.findOne({ _id: POLICY_ID, companyId }).session(session).lean().exec();
      assertOrThrow(policy, 503, t.AUTHORIZATION_POLICY_UNAVAILABLE);
      assertOrThrow(
        policy.grants.some(grant => grant.roleKey === 'admin' &&
          grant.resourceKey === 'company_membership' && grant.actionKey === 'update'),
        403,
        t.ERR_COMPANY_ACCESS_DENIED
      );
      await write(session, policy.grants);
    });
  } finally {
    await session.endSession();
  }
}

export async function createCompanyRole(
  actorId: string,
  companyId: string,
  name: string,
  permissions: PermissionPair[],
  lang?: string
) {
  const role = { key: `company-${new Types.ObjectId().toHexString()}`, name, hierarchyLevel: 1, permissions };
  await writeCustomCompanyRole(actorId, companyId, lang, async (session, grants) => {
    validateCompanyRolePermissions(permissions, grants, lang);
    await AuthorizationRole.create([{ companyId, ...role }], { session });
  });
  await recordCommittedCompanyLog({
    companyId,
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
  });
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
  await writeCustomCompanyRole(actorId, companyId, lang, async (session, grants) => {
    validateCompanyRolePermissions(permissions, grants, lang);
    previousRole = await AuthorizationRole.findOne({ key, companyId, active: true })
      .session(session)
      .lean<{ name: string; permissions?: PermissionPair[] } | null>()
      .exec();
    assertOrThrow(previousRole, 404, t.AUTHORIZATION_CUSTOM_ROLE_NOT_FOUND);
    const updated = await AuthorizationRole.updateOne(
      { key, companyId, active: true },
      { $set: { name, permissions } },
      { session }
    ).exec();
    assertOrThrow(updated.matchedCount, 404, t.AUTHORIZATION_CUSTOM_ROLE_NOT_FOUND);
  });
  if (previousRole) {
    const previous = previousRole as { name: string; permissions?: PermissionPair[] };
    const beforeSet = new Set((previous.permissions ?? []).map(p => `${key}:${permissionKey(p)}`));
    const afterSet = new Set(permissions.map(p => `${key}:${permissionKey(p)}`));
    const changes = [
      ...(previous.name !== name ? [{ id: 'name', field: 'name', before: previous.name, after: name }] : []),
      ...[...beforeSet].filter(value => !afterSet.has(value)).map((value, index) => ({
        id: `removed:${index}`, field: 'grant', before: value,
      })),
      ...[...afterSet].filter(value => !beforeSet.has(value)).map((value, index) => ({
        id: `added:${index}`, field: 'grant', after: value,
      })),
    ];
    if (changes.length > 0) {
      await recordCommittedCompanyLog({
        companyId,
        category: 'roles',
        actionCode: 'company_role.updated',
        result: 'success',
        actor: { type: 'user', id: actorId },
        entity: { type: 'company_role', id: key, label: name },
        changes,
      });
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
  let deletedRole: { name: string; permissions?: PermissionPair[] } | null = null;
  await writeCustomCompanyRole(actorId, companyId, lang, async session => {
    const deleted = await AuthorizationRole.findOneAndDelete({ key, companyId, active: true })
      .session(session)
      .lean<{ name: string; permissions?: PermissionPair[] } | null>()
      .exec();
    assertOrThrow(deleted, 404, t.AUTHORIZATION_CUSTOM_ROLE_NOT_FOUND);
    const assignment = await AuthorizationAssignment.exists({ companyId, roleKey: key }).session(session).exec();
    assertOrThrow(!assignment, 409, t.AUTHORIZATION_CUSTOM_ROLE_IN_USE);
    deletedRole = deleted;
  });
  if (deletedRole) {
    const deleted = deletedRole as { name: string; permissions?: PermissionPair[] };
    await recordCommittedCompanyLog({
      companyId,
      category: 'roles',
      actionCode: 'company_role.deleted',
      result: 'success',
      actor: { type: 'user', id: actorId },
      entity: { type: 'company_role', id: key, label: deleted.name },
      changes: [
        { id: 'name', field: 'name', before: deleted.name },
        ...(deleted.permissions ?? []).map((permission, index) => ({
          id: `removed:${index}`,
          field: 'grant',
          before: `${key}:${permissionKey(permission)}`,
        })),
      ],
    });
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
  const [assignment, policy] = await Promise.all([
    AuthorizationAssignment.findOne({ userId, companyId }).lean().exec(),
    getActivePolicy(companyId, lang),
  ]);
  assertOrThrow(assignment, 403, t.ERR_COMPANY_ACCESS_DENIED);
  const role = await AuthorizationRole.findOne({ ...rolesForCompany(companyId), key: assignment.roleKey }).lean().exec();
  assertOrThrow(role, 403, t.ERR_COMPANY_ACCESS_DENIED);
  const permissions = rolePermissions(role, policy.grants)
    .flatMap(item => {
      const permission = { resource: item.resourceKey, action: item.actionKey };
      // Other builds may use log grants in the same policy. Leave them stored but inactive here.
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
    permissions,
  };
}

export async function hasCompanyPermission(
  userId: string,
  companyId: string,
  resourceKey: AuthorizationResource,
  actionKey: AuthorizationAction
): Promise<boolean> {
  const [assignment, company] = await Promise.all([
    AuthorizationAssignment.findOne({ userId, companyId }).lean().exec(),
    Company.findById(companyId).select('dataDbName').lean().exec(),
  ]);
  if (!assignment || !company) return false;
  await ensureAuthorizationRoles();
  const policyModel = getCompanyAuthorizationPolicyModel(
    getTenantConnection(company.dataDbName || defaultTenantDbName(companyId))
  );
  const [policy, role] = await Promise.all([
    getActivePolicyFromModel(companyId, policyModel),
    AuthorizationRole.findOne({ ...rolesForCompany(companyId), key: assignment.roleKey }).lean().exec(),
  ]);
  if (!role) return false;
  return rolePermissions(role, policy.grants).some(
    item =>
      item.resourceKey === resourceKey &&
      item.actionKey === actionKey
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
  const assignments = await AuthorizationAssignment.find({ userId }).select('companyId').lean().exec();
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
      .select('name')
      .lean()
      .exec(),
    AuthorizationRole.find({ key: { $in: assignments.map(item => item.roleKey) } })
      .select('key name')
      .lean()
      .exec(),
  ]);
  const companyNames = new Map(companies.map(company => [String(company._id), company.name]));
  const roleNames = new Map(roles.map(role => [role.key, role.name]));

  return assignments.flatMap(assignment => {
    const companyId = String(assignment.companyId);
    const companyName = companyNames.get(companyId);
    if (!companyName) return [];
    return [{
      companyId,
      companyName,
      roleKey: assignment.roleKey,
      roleName: roleNames.get(assignment.roleKey) ?? assignment.roleKey,
    }];
  }).sort((left, right) => left.companyName.localeCompare(right.companyName));
}

export async function listManagedUserMemberships(userIds: string[]) {
  const membershipsByUser = new Map<string, { companyId: string; companyName: string; roleKey: string }[]>();
  if (!userIds.length) return membershipsByUser;

  const assignments = await AuthorizationAssignment.find({ userId: { $in: userIds } })
    .select('userId companyId roleKey').lean().exec();
  const companies = await Company.find({ _id: { $in: assignments.map(item => item.companyId) } })
    .select('name').lean().exec();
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

export async function listUserMembershipOptions(actorId: string, userId: string, lang?: string) {
  const t = getServerTexts(lang);
  assertObjectId(actorId, lang);
  assertObjectId(userId, lang);
  await requirePlatformCapability(actorId, 'users:manage', lang);
  assertOrThrow(await User.exists({ _id: userId }), 404, t.AUTHORIZATION_USER_NOT_FOUND);

  const [
    actorAssignments,
    targetAssignments,
    roles,
    platformCapabilities,
    targetPlatformAdmin,
  ] = await Promise.all([
    AuthorizationAssignment.find({ userId: actorId }).select('companyId roleKey').lean().exec(),
    AuthorizationAssignment.find({ userId }).select('companyId roleKey').lean().exec(),
    // Role keys are unique across companies, so the complete role set can be indexed here.
    AuthorizationRole.find({ active: true }).select('key name hierarchyLevel companyId').lean().exec(),
    getPlatformCapabilities(actorId),
    PlatformAdmin.exists({
      userId,
      capabilities: { $in: ['users:manage', 'companies:create'] },
    }),
  ]);
  const canManageAnyCompany = platformCapabilities.includes('memberships:manage:any_company');
  const actorRoles = new Map(actorAssignments.map(item => [String(item.companyId), item.roleKey]));
  const targetRoles = new Map(targetAssignments.map(item => [String(item.companyId), item.roleKey]));
  const roleLevels = new Map(roles.map(role => [role.key, role.hierarchyLevel]));
  const highestLevel = getHighestRoleLevel(roles);
  const rootRoleKeys = new Set(roles.filter(role => role.hierarchyLevel === highestLevel).map(role => role.key));
  const companies = await Company.find(
    canManageAnyCompany
      ? {}
      : { _id: { $in: [...new Set([...actorRoles.keys(), ...targetRoles.keys()])] } }
  ).select('name').sort({ name: 1, _id: 1 }).lean().exec();
  const policies = new Map(
    await Promise.all(companies.map(async company => {
      const companyId = String(company._id);
      return [companyId, await getActivePolicy(companyId, lang)] as const;
    }))
  );

  const protectedCompanies = await AuthorizationAssignment.aggregate<{ _id: Types.ObjectId }>([
    { $match: { roleKey: { $in: [...rootRoleKeys] }, companyId: { $in: targetAssignments.filter(item => rootRoleKeys.has(item.roleKey)).map(item => item.companyId) } } },
    { $group: { _id: '$companyId', adminCount: { $sum: 1 } } },
    { $match: { adminCount: 1 } },
  ]);
  const lastAdminCompanies = new Set(protectedCompanies.map(item => String(item._id)));

  return companies.flatMap(company => {
    const companyId = String(company._id);
    const actorRole = actorRoles.get(companyId);
    const roleKey = targetRoles.get(companyId) ?? null;
    const policy = policies.get(companyId);
    const hasPermission = (action: 'assign' | 'update' | 'delete') =>
      actorRole !== undefined &&
      roleLevels.has(actorRole) &&
      policy?.grants.some(grant =>
        grant.roleKey === actorRole &&
        grant.resourceKey === 'company_membership' &&
        grant.actionKey === action
      );
    const actorLevel = actorRole === undefined ? undefined : roleLevels.get(actorRole);
    const targetLevel = roleKey === null ? undefined : roleLevels.get(roleKey);
    const assignableRoles = roles
      .filter(role => !role.companyId || (
        String(role.companyId) === companyId && (canManageAnyCompany || actorRole === 'admin')
      ))
      .filter(role =>
        canManageAnyCompany ||
        (actorLevel !== undefined &&
          (role.hierarchyLevel < actorLevel ||
            (role.hierarchyLevel === highestLevel &&
              actorLevel === highestLevel &&
              Boolean(targetPlatformAdmin))))
      )
      .map(({ key, name, hierarchyLevel }) => ({ key, name, hierarchyLevel }));
    const canAdd = roleKey === null &&
      (userId !== actorId || canManageAnyCompany) &&
      assignableRoles.length > 0 &&
      (canManageAnyCompany || (actorLevel === highestLevel && hasPermission('assign')));
    const protectedLastAdmin = lastAdminCompanies.has(companyId) && roleKey !== null && rootRoleKeys.has(roleKey);
    const canUpdate = roleKey !== null &&
      userId !== actorId &&
      !protectedLastAdmin &&
      (canManageAnyCompany ||
        (canManageRoleLevel(actorLevel, targetLevel, highestLevel) &&
          hasPermission('update')));
    const canRemove = roleKey !== null &&
      userId !== actorId &&
      !protectedLastAdmin &&
      (canManageAnyCompany ||
        (canManageRoleLevel(actorLevel, targetLevel, highestLevel) &&
          hasPermission('delete')));
    if (roleKey === null && !canAdd) return [];
    return [{
      companyId,
      companyName: company.name,
      roleKey,
      assignableRoles,
      canAdd,
      canUpdate,
      canRemove,
      protectedLastAdmin,
    }];
  });
}

export async function getPlatformCapabilities(userId: string): Promise<PlatformCapability[]> {
  if (!Types.ObjectId.isValid(userId)) return [];
  const admin = await PlatformAdmin.findOne({ userId }).select('capabilities').lean().exec();
  return admin?.capabilities ?? [];
}

export async function requirePlatformCapability(
  userId: string,
  capability: PlatformCapability,
  lang?: string
): Promise<void> {
  const capabilities = await getPlatformCapabilities(userId);
  assertOrThrow(
    capabilities.includes(capability),
    403,
    getServerTexts(lang).ERR_COMPANY_ACCESS_DENIED
  );
}

export async function updatePolicy(
  actorId: string,
  companyId: string,
  expectedRevision: number,
  grants: AuthorizationGrantRecord[],
  lang?: string
) {
  const t = getServerTexts(lang);
  assertObjectId(actorId, lang);
  assertObjectId(companyId, lang);
  const current = await getActivePolicy(companyId, lang);
  assertOrThrow(
    Number.isInteger(expectedRevision) && expectedRevision === current.revision,
    409,
    t.AUTHORIZATION_POLICY_CONFLICT
  );

  const roles = await AuthorizationRole.find(globalRoles).select('key').lean().exec();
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
    const key = `${item.roleKey}:${item.resourceKey}:${item.actionKey}`;
    assertOrThrow(!seen.has(key), 400, t.AUTHORIZATION_INVALID_INPUT);
    seen.add(key);
  }

  const lockedBefore = current.grants
    .filter(item => LOCKED_RESOURCES.has(item.resourceKey))
    .map(item => `${item.roleKey}:${item.resourceKey}:${item.actionKey}`)
    .sort();
  const lockedAfter = grants
    .filter(item => LOCKED_RESOURCES.has(item.resourceKey))
    .map(item => `${item.roleKey}:${item.resourceKey}:${item.actionKey}`)
    .sort();
  assertOrThrow(
    JSON.stringify(lockedBefore) === JSON.stringify(lockedAfter),
    403,
    t.AUTHORIZATION_PROTECTED_GRANT
  );

  const now = new Date();
  const nextRevision = expectedRevision + 1;
  const revision: AuthorizationPolicyRevisionRecord = {
    revision: nextRevision,
    grants,
    actorId,
    createdAt: now,
  };
  const before = new Set(current.grants.map(item => `${item.roleKey}:${item.resourceKey}:${item.actionKey}`));
  const after = new Set(grants.map(item => `${item.roleKey}:${item.resourceKey}:${item.actionKey}`));
  const changes = [
    ...[...before].filter(value => !after.has(value)).map((value, index) => ({
      id: `removed:${index}`, field: 'grant', before: value,
    })),
    ...[...after].filter(value => !before.has(value)).map((value, index) => ({
      id: `added:${index}`, field: 'grant', after: value,
    })),
  ];
  const policyModel = await getCompanyPolicyModel(companyId, lang);
  const result = await policyModel.updateOne(
    { _id: POLICY_ID, companyId, revision: expectedRevision },
    {
      $set: { grants, revision: nextRevision, updatedAt: now, updatedBy: actorId },
      $push: { history: { $each: [revision], $slice: -MAX_POLICY_HISTORY } },
    }
  ).exec();
  assertOrThrow(result.modifiedCount === 1, 409, t.AUTHORIZATION_POLICY_CONFLICT);

  // Role policy changes are already committed. A logger failure is reported operationally and
  // must not roll back the central or tenant policy mutation.
  await recordCommittedCompanyLog({
    companyId,
    category: 'roles',
    actionCode: 'authorization.policy.updated',
    result: 'success',
    actor: { type: 'user', id: actorId },
    entity: { type: 'authorization_policy', id: String(nextRevision) },
    changes,
  });
  return getPolicyResponse(companyId);
}

export async function restorePolicyRevision(
  actorId: string,
  companyId: string,
  sourceRevision: number,
  expectedRevision: number,
  lang?: string
) {
  const policy = await getActivePolicy(companyId, lang);
  assertOrThrow(policy.revision === expectedRevision, 409, getServerTexts(lang).AUTHORIZATION_POLICY_CONFLICT);
  const source = policy.history.find(item => item.revision === sourceRevision);
  assertOrThrow(source, 404, getServerTexts(lang).AUTHORIZATION_REVISION_NOT_FOUND);
  return updatePolicy(actorId, companyId, expectedRevision, source.grants, lang);
}

export async function listCompanyAssignments(companyId: string, lang?: string) {
  assertObjectId(companyId, lang);
  const assignments = await AuthorizationAssignment.find({ companyId }).lean().exec();
  const users = await User.find({ _id: { $in: assignments.map(item => item.userId) } })
    .select('name email')
    .lean()
    .exec();
  const usersById = new Map(users.map(user => [String(user._id), user]));
  return assignments.flatMap(item => {
    const user = usersById.get(String(item.userId));
    return user
      ? [{
          userId: String(item.userId),
          companyId: String(item.companyId),
          roleKey: item.roleKey,
          name: user.name,
          email: user.email,
        }]
      : [];
  });
}

async function assertAssignableCompanyUserRole(
  actorId: string,
  companyId: string,
  roleKey: string,
  lang?: string,
  session?: ClientSession
) {
  const actorQuery = AuthorizationAssignment.findOne({ userId: actorId, companyId });
  const rolesQuery = AuthorizationRole.find(rolesForCompany(companyId)).select('key hierarchyLevel');
  const globalCapabilityQuery = PlatformAdmin.findOne({
    userId: actorId,
    capabilities: 'memberships:manage:any_company',
  }).select('_id');
  if (session) {
    actorQuery.session(session);
    rolesQuery.session(session);
    globalCapabilityQuery.session(session);
  }
  const [actor, roles, globalCapability] = await Promise.all([
    actorQuery.lean().exec(),
    rolesQuery.lean().exec(),
    globalCapabilityQuery.lean().exec(),
  ]);
  const hasGlobalCapability = Boolean(globalCapability);
  const highestLevel = getHighestRoleLevel(roles);
  const roleLevels = new Map(roles.map(role => [role.key, role.hierarchyLevel]));
  const actorLevel = actor ? roleLevels.get(actor.roleKey) : undefined;
  const targetLevel = roleLevels.get(roleKey);
  const t = getServerTexts(lang);
  assertOrThrow(
    hasGlobalCapability || actorLevel === highestLevel,
    403,
    t.ERR_COMPANY_ACCESS_DENIED
  );
  assertOrThrow(
    targetLevel !== undefined &&
      (hasGlobalCapability || (actorLevel !== undefined && targetLevel < actorLevel)),
    403,
    t.AUTHORIZATION_ADMIN_ROLE_RESTRICTED
  );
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
  const platformCapabilities = await getPlatformCapabilities(actorId);
  assertOrThrow(
    platformCapabilities.includes('users:manage'),
    403,
    t.ERR_COMPANY_ACCESS_DENIED
  );
  const canManageAnyCompany = platformCapabilities.includes('memberships:manage:any_company');
  if (!canManageAnyCompany) {
    await requireCompanyPermission(actorId, companyId, 'company_membership', 'create', lang);
  }
  await assertAssignableCompanyUserRole(actorId, companyId, roleKey, lang);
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

  const createInSession = async (session: ClientSession, addEvent: AddCompanyLog) => {
    const company = await Company.updateOne(
      { _id: companyId },
      { $inc: { authorizationRevision: 1 } },
      { session }
    ).exec();
    assertOrThrow(company.matchedCount, 404, t.AUTHORIZATION_INVALID_INPUT);
    await assertAssignableCompanyUserRole(actorId, companyId, roleKey, lang, session);
    const createdUser = options?.passwordHash
      ? await userService.createVerifiedInvitedUser(email, name, options.passwordHash, { session })
      : await userService.createInvitedUser(email, name, { session });
    await AuthorizationAssignment.create(
      [{ userId: createdUser._id, companyId, roleKey, actorId }],
      { session }
    );
    addEvent({
      companyId,
      category: 'users',
      actionCode: 'managed_user.created',
      result: 'success',
      actor: { type: 'user', id: actorId },
      entity: { type: 'managed_user', id: String(createdUser._id) },
    });
    addEvent(companyAssignmentLog({
      actorId,
      targetUserId: String(createdUser._id),
      companyId,
      action: 'assign',
      newRoleKey: roleKey,
    }));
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
    actorId, companyId, [userId], roleKey, 'update', lang, expectedRoleKey, relatedEventId
  );
  return assignment;
}

export async function requireCompanyAssignmentAccess(actorId: string, companyId: string, lang?: string) {
  await requireCompanyPermission(actorId, companyId, 'company_membership', 'assign', lang);
  await requirePlatformCapability(actorId, 'users:manage', lang);
  const [actor, roles] = await Promise.all([
    AuthorizationAssignment.findOne({ userId: actorId, companyId }).select('roleKey').lean(),
    AuthorizationRole.find({ active: true }).select('key hierarchyLevel').lean().exec(),
  ]);
  const roleLevels = new Map(roles.map(role => [role.key, role.hierarchyLevel]));
  const highestLevel = getHighestRoleLevel(roles);
  assertOrThrow(
    actor && roleLevels.get(actor.roleKey) === highestLevel,
    403,
    getServerTexts(lang).ERR_COMPANY_ACCESS_DENIED
  );
}

export function assignCompanyUsers(
  actorId: string,
  companyId: string,
  userIds: string[],
  roleKey: string,
  lang?: string,
  relatedEventId?: string
) {
  return writeCompanyAssignments(actorId, companyId, userIds, roleKey, 'assign', lang, undefined, relatedEventId);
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
  const includesActor = ids.includes(new Types.ObjectId(actorId).toHexString());
  const capabilities = await getPlatformCapabilities(actorId);
  const globalMembershipAccess = capabilities.includes('memberships:manage:any_company');
  assertOrThrow(
    !includesActor || (mode === 'assign' && globalMembershipAccess && capabilities.includes('users:manage')),
    403,
    t.AUTHORIZATION_ADMIN_ROLE_MANAGE_RESTRICTED
  );
  if (!globalMembershipAccess) {
    if (mode === 'assign') await requireCompanyAssignmentAccess(actorId, companyId, lang);
    else await requireCompanyPermission(actorId, companyId, 'company_membership', 'update', lang);
  }
  const policyModel = await getCompanyPolicyModel(companyId, lang);
  const policy = await policyModel.findOne({ _id: POLICY_ID, companyId }).lean().exec();

  await runWithCompanyLogs(async (session, addEvent) => {
    const company = await Company.updateOne(
      { _id: companyId },
      { $inc: { authorizationRevision: 1 } },
      { session }
    ).exec();
    assertOrThrow(company.matchedCount, 404, t.AUTHORIZATION_INVALID_INPUT);
    const [actor, globalCapability] = await Promise.all([
      AuthorizationAssignment.findOne({ userId: actorId, companyId }).session(session).lean(),
      PlatformAdmin.findOne({
        userId: actorId,
        capabilities: 'memberships:manage:any_company',
      }).select('_id').session(session).lean().exec(),
    ]);
    const hasGlobalCapability = Boolean(globalCapability);
    assertOrThrow(
      hasGlobalCapability ||
        Boolean(actor && policy?.grants.some(item =>
          item.roleKey === actor.roleKey &&
          item.resourceKey === 'company_membership' &&
          item.actionKey === mode
        )),
      403,
      t.ERR_COMPANY_ACCESS_DENIED
    );
    const roles = await AuthorizationRole.find(rolesForCompany(companyId))
      .select('key hierarchyLevel companyId').session(session).lean().exec();
    const roleLevels = new Map(roles.map(item => [item.key, item.hierarchyLevel]));
    const highestLevel = getHighestRoleLevel(roles);
    const actorLevel = actor ? roleLevels.get(actor.roleKey) : undefined;
    const targetLevel = roleLevels.get(roleKey);
    assertOrThrow(targetLevel !== undefined, 404, t.AUTHORIZATION_INVALID_INPUT);
    assertOrThrow(
      !roles.find(role => role.key === roleKey)?.companyId || hasGlobalCapability || actor?.roleKey === 'admin',
      403,
      t.ERR_COMPANY_ACCESS_DENIED
    );
    assertOrThrow(
      mode !== 'assign' || hasGlobalCapability || actorLevel === highestLevel,
      403,
      t.ERR_COMPANY_ACCESS_DENIED
    );
    const current = await AuthorizationAssignment.find({ userId: { $in: ids }, companyId }).session(session).lean();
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
        current.every(item =>
          (hasGlobalCapability ||
            canManageRoleLevel(actorLevel, roleLevels.get(item.roleKey), highestLevel)) &&
          !item.userId.equals(actorId)
        ),
        403,
        t.AUTHORIZATION_ADMIN_ROLE_MANAGE_RESTRICTED
      );
    }
    const assigningRootRole = targetLevel === highestLevel;
    assertOrThrow(
      hasGlobalCapability ||
        (actorLevel !== undefined && (targetLevel < actorLevel || assigningRootRole)),
      403,
      t.AUTHORIZATION_ADMIN_ROLE_RESTRICTED
    );
    assertOrThrow(
      await User.countDocuments({ _id: { $in: ids } }).session(session) === ids.length,
      404,
      t.AUTHORIZATION_INVALID_INPUT
    );
    if (assigningRootRole && !hasGlobalCapability) {
      const operatorCount = await PlatformAdmin.countDocuments({
        userId: { $in: ids },
        capabilities: { $in: ['users:manage', 'companies:create'] },
      }).session(session);
      assertOrThrow(
        actorLevel === highestLevel && operatorCount === ids.length,
        403,
        t.AUTHORIZATION_ADMIN_ROLE_RESTRICTED
      );
    }
    const rootRoleKeys = new Set(roles.filter(item => item.hierarchyLevel === highestLevel).map(item => item.key));
    const adminsRemoved = assigningRootRole ? 0 : current.filter(item => rootRoleKeys.has(item.roleKey)).length;
    if (adminsRemoved) {
      const adminCount = await AuthorizationAssignment.countDocuments({
        companyId,
        roleKey: { $in: [...rootRoleKeys] },
      }).session(session);
      assertOrThrow(adminCount > adminsRemoved, 409, t.AUTHORIZATION_LAST_ADMIN);
    }
    const previousRoles = new Map(current.map(item => [String(item.userId), item.roleKey]));
    const changedIds = ids.filter(userId => previousRoles.get(userId) !== roleKey);
    if (!changedIds.length) return;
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
      await AuthorizationAssignmentAudit.create([{
        actorId,
        targetUserId: userId,
        companyId,
        action: mode === 'update' ? 'change' : 'assign',
        ...(oldRoleKey !== undefined ? { oldRoleKey } : {}),
        newRoleKey: roleKey,
      }], { session });
      addEvent(companyAssignmentLog({
        actorId,
        targetUserId: userId,
        companyId,
        action: mode === 'update' ? 'change' : 'assign',
        ...(oldRoleKey !== undefined ? { oldRoleKey } : {}),
        newRoleKey: roleKey,
        ...(relatedEventId ? { relatedEventId } : {}),
      }));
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
  const globalMembershipAccess =
    (await getPlatformCapabilities(actorId)).includes('memberships:manage:any_company');
  if (!globalMembershipAccess) {
    await requireCompanyPermission(actorId, companyId, 'company_membership', 'delete', lang);
  }
  const policyModel = await getCompanyPolicyModel(companyId, lang);
  const policy = await policyModel.findOne({ _id: POLICY_ID, companyId }).lean().exec();

  await runWithCompanyLogs(async (session, addEvent) => {
    await Company.updateOne(
      { _id: companyId },
      { $inc: { authorizationRevision: 1 } },
      { session }
    ).exec();
    const [actor, current, globalCapability] = await Promise.all([
      AuthorizationAssignment.findOne({ userId: actorId, companyId }).session(session).lean(),
      AuthorizationAssignment.findOne({ userId, companyId }).session(session).exec(),
      PlatformAdmin.findOne({
        userId: actorId,
        capabilities: 'memberships:manage:any_company',
      }).select('_id').session(session).lean().exec(),
    ]);
    const hasGlobalCapability = Boolean(globalCapability);
    assertOrThrow(current, 404, t.AUTHORIZATION_ASSIGNMENT_NOT_FOUND);
    if (expectedRoleKey !== undefined) {
      assertOrThrow(current.roleKey === expectedRoleKey, 409, t.AUTHORIZATION_ASSIGNMENT_CONFLICT);
    }
    assertOrThrow(
      hasGlobalCapability ||
        Boolean(actor && policy?.grants.some(item =>
          item.roleKey === actor.roleKey &&
          item.resourceKey === 'company_membership' &&
          item.actionKey === 'delete'
        )),
      403,
      t.ERR_COMPANY_ACCESS_DENIED
    );
    const roles = await AuthorizationRole.find(rolesForCompany(companyId))
      .select('key hierarchyLevel').session(session).lean().exec();
    const roleLevels = new Map(roles.map(item => [item.key, item.hierarchyLevel]));
    const highestLevel = getHighestRoleLevel(roles);
    if (!hasGlobalCapability) {
      assertOrThrow(
        actor &&
          canManageRoleLevel(
            roleLevels.get(actor.roleKey),
            roleLevels.get(current.roleKey),
            highestLevel
          ),
        403,
        t.AUTHORIZATION_ADMIN_ROLE_MANAGE_RESTRICTED
      );
    }
    const rootRoleKeys = roles.filter(role => role.hierarchyLevel === highestLevel).map(role => role.key);
    if (rootRoleKeys.includes(current.roleKey)) {
      const adminCount = await AuthorizationAssignment.countDocuments({
        companyId,
        roleKey: { $in: rootRoleKeys },
      }).session(session);
      assertOrThrow(adminCount > 1, 409, t.AUTHORIZATION_LAST_ADMIN);
    }
    assertOrThrow(userId !== actorId, 403, t.AUTHORIZATION_ADMIN_ROLE_MANAGE_RESTRICTED);
    await AuthorizationAssignment.deleteOne({ userId, companyId }, { session }).exec();
    await AuthorizationAssignmentAudit.create([{
      actorId,
      targetUserId: userId,
      companyId,
      action: 'revoke',
      oldRoleKey: current.roleKey,
    }], { session });
    addEvent(companyAssignmentLog({
      actorId,
      targetUserId: userId,
      companyId,
      action: 'revoke',
      oldRoleKey: current.roleKey,
      ...(relatedEventId ? { relatedEventId } : {}),
    }));
  });
}

export async function deleteManagedUser(actorId: string, userId: string, lang?: string) {
  const t = getServerTexts(lang);
  assertObjectId(actorId, lang);
  assertObjectId(userId, lang);
  await requirePlatformCapability(actorId, 'users:manage', lang);
  assertOrThrow(actorId !== userId, 403, t.AUTHORIZATION_USER_DELETE_SELF);

  await runWithCompanyLogs(async (session, addEvent) => {
    const target = await User.findById(userId).select('_id').session(session).lean().exec();
    assertOrThrow(target, 404, t.AUTHORIZATION_USER_NOT_FOUND);

    const assignments = await AuthorizationAssignment.find({ userId })
      .select('companyId roleKey')
      .session(session)
      .lean()
      .exec();
    const adminAssignments = assignments.filter(assignment => assignment.roleKey === 'admin');
    for (const assignment of adminAssignments) {
      const adminCount = await AuthorizationAssignment.countDocuments({
        companyId: assignment.companyId,
        roleKey: 'admin',
      }).session(session);
      assertOrThrow(adminCount > 1, 409, t.AUTHORIZATION_USER_LAST_ADMIN);
    }

    const companyIds = assignments.map(assignment => assignment.companyId);
    if (companyIds.length > 0) {
      await Company.updateMany(
        { _id: { $in: companyIds } },
        { $inc: { authorizationRevision: 1 } },
        { session }
      ).exec();
      for (const assignment of assignments) {
        addEvent(companyAssignmentLog({
          actorId,
          targetUserId: userId,
          companyId: String(assignment.companyId),
          action: 'revoke',
          oldRoleKey: assignment.roleKey,
        }));
      }
      await AuthorizationAssignment.deleteMany({ userId }, { session }).exec();
    }

    await PlatformAdmin.deleteOne({ userId }, { session }).exec();
    // Preferences are private; company-owned content and audit history are retained.
    await UserViewPreference.deleteMany({ userId }, { session }).exec();
    const deleted = await User.findByIdAndDelete(userId, { session }).exec();
    assertOrThrow(deleted, 404, t.AUTHORIZATION_USER_NOT_FOUND);
    for (const companyId of companyIds) {
      addEvent({
        companyId: String(companyId),
        category: 'users',
        actionCode: 'managed_user.deleted',
        result: 'success',
        actor: { type: 'user', id: actorId },
        entity: { type: 'managed_user', id: userId },
      });
    }
  });
}

export async function assignInitialCompanyAdmin(
  actorId: string,
  companyId: string,
  lang: string | undefined,
  session: ClientSession,
  addEvent: AddCompanyLog
) {
  assertObjectId(actorId, lang);
  assertObjectId(companyId, lang);
  await requirePlatformCapability(actorId, 'companies:create', lang);
  await ensureAuthorizationRoles();
  const role = await AuthorizationRole.findOne({ key: 'admin', active: true }).lean().exec();
  assertOrThrow(role, 503, getServerTexts(lang).AUTHORIZATION_POLICY_UNAVAILABLE);
  const existing = await AuthorizationAssignment.findOne({ userId: actorId, companyId })
    .session(session ?? null)
    .lean()
    .exec();
  if (existing) return;
  await AuthorizationAssignment.updateOne(
    { userId: actorId, companyId },
    {
      $setOnInsert: { userId: actorId, companyId, roleKey: role.key, actorId },
    },
    { upsert: true, session }
  ).exec();
  addEvent(companyAssignmentLog({ actorId, targetUserId: actorId, companyId, action: 'assign', newRoleKey: role.key }));
}

export async function assignInitialLegacyCompanyAdmin(
  userId: string,
  companyId: string,
  lang?: string
) {
  const t = getServerTexts(lang);
  assertObjectId(userId, lang);
  assertObjectId(companyId, lang);
  await requirePlatformCapability(userId, 'users:manage', lang);
  await ensureAuthorizationRoles();

  const [user, company, role] = await Promise.all([
    User.findById(userId).select('companyIds emailVerified provider passwordHash').lean(),
    Company.exists({ _id: companyId }),
    AuthorizationRole.findOne({ key: 'admin', active: true }).lean(),
  ]);
  assertOrThrow(user, 404, t.AUTHORIZATION_INVALID_INPUT);
  assertOrThrow(
    user.emailVerified === true && user.provider === 'local' && Boolean(user.passwordHash),
    403,
    t.AUTHORIZATION_INVALID_INPUT
  );
  assertOrThrow(company, 404, t.ERR_COMPANY_NOT_FOUND);
  assertOrThrow(
    (user.companyIds ?? []).length === 1 && String(user.companyIds?.[0]) === companyId,
    409,
    t.AUTHORIZATION_POLICY_CONFLICT
  );
  assertOrThrow(role, 503, t.AUTHORIZATION_POLICY_UNAVAILABLE);

  await runWithCompanyLogs(async (session, addEvent) => {
    await Company.updateOne(
      { _id: companyId },
      { $inc: { authorizationRevision: 1 } },
      { session }
    ).exec();
    const current = await AuthorizationAssignment.findOne({ userId, companyId })
      .session(session)
      .exec();
    if (current) {
      assertOrThrow(current.roleKey === role.key, 409, t.AUTHORIZATION_POLICY_CONFLICT);
      return;
    }
    await AuthorizationAssignment.create(
      [{ userId, companyId, roleKey: role.key, actorId: userId }],
      { session }
    );
    addEvent(companyAssignmentLog({
      actorId: userId,
      targetUserId: userId,
      companyId,
      action: 'assign',
      newRoleKey: role.key,
    }));
  });
  return { userId, companyId, roleKey: role.key };
}

export async function addPlatformCapabilities(
  userId: string,
  capabilities: PlatformCapability[],
  actorId = userId
) {
  assertObjectId(userId);
  assertObjectId(actorId);
  const userExists = await User.exists({ _id: userId });
  assertOrThrow(userExists, 404, getServerTexts().AUTHORIZATION_INVALID_INPUT);
  await PlatformAdmin.updateOne(
    { userId },
    {
      $addToSet: { capabilities: { $each: capabilities } },
      $setOnInsert: { userId, createdBy: actorId, createdAt: new Date() },
    },
    { upsert: true, runValidators: true }
  ).exec();
}
