import mongoose, { Types, type ClientSession } from 'mongoose';
import {
  AuthorizationAssignment,
  AuthorizationAssignmentAudit,
  AuthorizationPolicy,
  AuthorizationRole,
  PlatformAdmin,
  type AuthorizationGrantRecord,
  type AuthorizationPolicyRevisionRecord,
  type PlatformCapability,
} from '../models/authorizationModels.js';
import { Company } from '../models/companyModel.js';
import { User } from '../models/userModel.js';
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
  company_membership: ['read', 'assign', 'manage'],
} as const;

type AuthorizationResource = keyof typeof AUTHORIZATION_CATALOG;
type AuthorizationAction = (typeof AUTHORIZATION_CATALOG)[AuthorizationResource][number];

const INITIAL_ROLES = [
  { key: 'admin', name: 'Admin' },
  { key: 'client', name: 'Empresario' },
  { key: 'employee', name: 'Empleado' },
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

const INITIAL_GRANTS: AuthorizationGrantRecord[] = [
  ...readRunExport('admin', 'report'),
  ...allTemplates('admin'),
  ...all('admin', 'virtual_parameter'),
  ...all('admin', 'data_source'),
  ...all('admin', 'company_settings'),
  ...all('admin', 'company_membership'),
  ...readRunExport('client', 'report'),
  ...allTemplates('client'),
  grant('client', 'virtual_parameter', 'read'),
  grant('client', 'virtual_parameter', 'create'),
  ...all('client', 'data_source'),
  ...readRunExport('employee', 'report'),
  ...allTemplates('employee'),
];

const POLICY_ID = 'active';
const MAX_POLICY_HISTORY = 50;
const LOCKED_RESOURCES = new Set(['company_settings', 'company_membership']);

let seededDatabase: string | undefined;

async function ensureAuthorizationData(): Promise<void> {
  const database = mongoose.connection.name;
  if (seededDatabase === database) return;

  await Promise.all(
    INITIAL_ROLES.map(role =>
      AuthorizationRole.updateOne({ key: role.key }, { $setOnInsert: role }, { upsert: true })
    )
  );
  await AuthorizationRole.updateOne(
    { key: 'client', name: 'Empresa' },
    { $set: { name: 'Empresario' } }
  ).exec();
  const initialRevision: AuthorizationPolicyRevisionRecord = {
    revision: 1,
    grants: INITIAL_GRANTS,
    actorId: 'system',
    createdAt: new Date(),
  };
  await AuthorizationPolicy.updateOne(
    { _id: POLICY_ID },
    {
      $setOnInsert: {
        revision: 1,
        grants: INITIAL_GRANTS,
        history: [initialRevision],
        updatedAt: initialRevision.createdAt,
        updatedBy: 'system',
      },
    },
    { upsert: true }
  );
  seededDatabase = database;
}

function assertObjectId(value: string, lang?: string): asserts value is string {
  assertOrThrow(
    Types.ObjectId.isValid(value),
    400,
    getServerTexts(lang).AUTHORIZATION_INVALID_INPUT
  );
}

export async function getActivePolicy() {
  await ensureAuthorizationData();
  const policy = await AuthorizationPolicy.findById(POLICY_ID).lean().exec();
  assertOrThrow(policy, 503, getServerTexts().AUTHORIZATION_POLICY_UNAVAILABLE);
  return policy;
}

export async function getPolicyResponse() {
  const [policy, roles] = await Promise.all([
    getActivePolicy(),
    AuthorizationRole.find({ active: true }).sort({ key: 1 }).lean().exec(),
  ]);
  return {
    revision: policy.revision,
    roles: roles.map(({ key, name }) => ({ key, name })),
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

export async function getEffectivePermissions(userId: string, companyId: string, lang?: string) {
  assertObjectId(userId, lang);
  assertObjectId(companyId, lang);
  const t = getServerTexts(lang);
  const [assignment, policy] = await Promise.all([
    AuthorizationAssignment.findOne({ userId, companyId }).lean().exec(),
    getActivePolicy(),
  ]);
  assertOrThrow(assignment, 403, t.ERR_COMPANY_ACCESS_DENIED);
  const companyExists = await Company.exists({ _id: companyId });
  assertOrThrow(companyExists, 404, t.ERR_COMPANY_NOT_FOUND);
  const role = await AuthorizationRole.findOne({ key: assignment.roleKey, active: true }).lean().exec();
  assertOrThrow(role, 403, t.ERR_COMPANY_ACCESS_DENIED);
  return {
    companyId,
    permissions: policy.grants
      .filter(item => item.roleKey === assignment.roleKey)
      .map(({ resourceKey, actionKey }) => ({ resource: resourceKey, action: actionKey })),
  };
}

export async function hasCompanyPermission(
  userId: string,
  companyId: string,
  resourceKey: AuthorizationResource,
  actionKey: AuthorizationAction
): Promise<boolean> {
  const [assignment, policy] = await Promise.all([
    AuthorizationAssignment.findOne({ userId, companyId }).lean().exec(),
    getActivePolicy(),
  ]);
  if (!assignment) return false;
  const [company, role] = await Promise.all([
    Company.exists({ _id: companyId }),
    AuthorizationRole.exists({ key: assignment.roleKey, active: true }),
  ]);
  if (!company || !role) return false;
  return policy.grants.some(
    item =>
      item.roleKey === assignment.roleKey &&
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
  expectedRevision: number,
  grants: AuthorizationGrantRecord[],
  lang?: string
) {
  const t = getServerTexts(lang);
  assertObjectId(actorId, lang);
  const current = await getActivePolicy();
  assertOrThrow(
    Number.isInteger(expectedRevision) && expectedRevision === current.revision,
    409,
    t.AUTHORIZATION_POLICY_CONFLICT
  );

  const roles = await AuthorizationRole.find({ active: true }).select('key').lean().exec();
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
  const result = await AuthorizationPolicy.updateOne(
    { _id: POLICY_ID, revision: expectedRevision },
    {
      $set: { grants, revision: nextRevision, updatedAt: now, updatedBy: actorId },
      $push: { history: { $each: [revision], $slice: -MAX_POLICY_HISTORY } },
    }
  ).exec();
  assertOrThrow(result.modifiedCount === 1, 409, t.AUTHORIZATION_POLICY_CONFLICT);
  return getPolicyResponse();
}

export async function restorePolicyRevision(
  actorId: string,
  sourceRevision: number,
  expectedRevision: number,
  lang?: string
) {
  const policy = await getActivePolicy();
  assertOrThrow(policy.revision === expectedRevision, 409, getServerTexts(lang).AUTHORIZATION_POLICY_CONFLICT);
  const source = policy.history.find(item => item.revision === sourceRevision);
  assertOrThrow(source, 404, getServerTexts(lang).AUTHORIZATION_REVISION_NOT_FOUND);
  return updatePolicy(actorId, expectedRevision, source.grants, lang);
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

export async function setCompanyAssignment(
  actorId: string,
  companyId: string,
  userId: string,
  roleKey: string,
  lang?: string
) {
  const t = getServerTexts(lang);
  assertObjectId(actorId, lang);
  assertObjectId(companyId, lang);
  assertObjectId(userId, lang);
  await requirePlatformCapability(actorId, 'users:manage', lang);
  await requireCompanyPermission(actorId, companyId, 'company_membership', 'assign', lang);

  const [company, user, role] = await Promise.all([
    Company.exists({ _id: companyId }),
    User.findById(userId).select('_id').lean().exec(),
    AuthorizationRole.findOne({ key: roleKey, active: true }).lean().exec(),
  ]);
  assertOrThrow(company && user && role, 404, t.AUTHORIZATION_INVALID_INPUT);

  if (roleKey === 'admin') {
    const isOperator = await PlatformAdmin.exists({
      userId,
      capabilities: { $in: ['users:manage', 'companies:create'] },
    });
    assertOrThrow(isOperator, 403, t.AUTHORIZATION_ADMIN_ROLE_RESTRICTED);
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await Company.updateOne(
        { _id: companyId },
        { $inc: { authorizationRevision: 1 } },
        { session }
      ).exec();
      const current = await AuthorizationAssignment.findOne({ userId, companyId }).session(session).exec();
      if (current?.roleKey === roleKey) return;
      if (current?.roleKey === 'admin' && roleKey !== 'admin') {
        const adminCount = await AuthorizationAssignment.countDocuments({
          companyId,
          roleKey: 'admin',
        }).session(session);
        assertOrThrow(adminCount > 1, 409, t.AUTHORIZATION_LAST_ADMIN);
      }
      await AuthorizationAssignment.updateOne(
        { userId, companyId },
        {
          $set: { roleKey, actorId, updatedAt: new Date() },
          $setOnInsert: { createdAt: new Date() },
        },
        { upsert: true, session, runValidators: true }
      ).exec();
      const action = current ? 'change' : 'assign';
      await AuthorizationAssignmentAudit.create(
        [{
          actorId,
          targetUserId: userId,
          companyId,
          action,
          ...(current ? { oldRoleKey: current.roleKey } : {}),
          newRoleKey: roleKey,
        }],
        { session }
      );
    });
  } finally {
    await session.endSession();
  }
  return { userId, companyId, roleKey };
}

export async function removeCompanyAssignment(
  actorId: string,
  companyId: string,
  userId: string,
  lang?: string
) {
  const t = getServerTexts(lang);
  assertObjectId(actorId, lang);
  assertObjectId(companyId, lang);
  assertObjectId(userId, lang);
  await requirePlatformCapability(actorId, 'users:manage', lang);
  await requireCompanyPermission(actorId, companyId, 'company_membership', 'assign', lang);

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await Company.updateOne(
        { _id: companyId },
        { $inc: { authorizationRevision: 1 } },
        { session }
      ).exec();
      const current = await AuthorizationAssignment.findOne({ userId, companyId }).session(session).exec();
      assertOrThrow(current, 404, t.AUTHORIZATION_ASSIGNMENT_NOT_FOUND);
      if (current.roleKey === 'admin') {
        const adminCount = await AuthorizationAssignment.countDocuments({
          companyId,
          roleKey: 'admin',
        }).session(session);
        assertOrThrow(adminCount > 1, 409, t.AUTHORIZATION_LAST_ADMIN);
      }
      await AuthorizationAssignment.deleteOne({ userId, companyId }, { session }).exec();
      await AuthorizationAssignmentAudit.create(
        [{
          actorId,
          targetUserId: userId,
          companyId,
          action: 'revoke',
          oldRoleKey: current.roleKey,
        }],
        { session }
      );
    });
  } finally {
    await session.endSession();
  }
}

export async function assignInitialCompanyAdmin(
  actorId: string,
  companyId: string,
  lang?: string,
  session?: ClientSession
) {
  assertObjectId(actorId, lang);
  assertObjectId(companyId, lang);
  await requirePlatformCapability(actorId, 'companies:create', lang);
  await ensureAuthorizationData();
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
  await AuthorizationAssignmentAudit.create(
    [{
      actorId,
      targetUserId: actorId,
      companyId,
      action: 'assign',
      newRoleKey: role.key,
    }],
    { session }
  );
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
  await ensureAuthorizationData();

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

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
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
      await AuthorizationAssignmentAudit.create(
        [{
          actorId: userId,
          targetUserId: userId,
          companyId,
          action: 'assign',
          newRoleKey: role.key,
        }],
        { session }
      );
    });
  } finally {
    await session.endSession();
  }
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
