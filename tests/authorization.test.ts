import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import type { Request } from 'express';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);

const replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
await mongoose.connect(replicaSet.getUri(), { dbName: 'authorization' });

const { AuthorizationAssignment, AuthorizationAssignmentAudit, PlatformAdmin } = await import(
  '../models/authorizationModels.js'
);
const { Company } = await import('../models/companyModel.js');
const { User } = await import('../models/userModel.js');
const authorization = await import('../services/authorizationService.js');
const userService = await import('../services/userService.js');

const actor = await User.create({
  name: 'Databi Admin',
  email: 'platform-admin@example.com',
  passwordHash: 'test',
  provider: 'local',
  emailVerified: true,
  companyIds: [],
});
const company = await Company.create({ name: 'Company A' });
const client = await User.create({
  name: 'Client',
  email: 'client@example.com',
  passwordHash: 'test',
  provider: 'local',
  emailVerified: true,
  companyIds: [],
});
const employee = await User.create({
  name: 'Employee',
  email: 'employee@example.com',
  passwordHash: 'test',
  provider: 'local',
  emailVerified: true,
  companyIds: [],
});

before(async () => {
  await authorization.getPolicyResponse();
  await PlatformAdmin.create({
    userId: actor._id,
    capabilities: ['users:manage', 'policy:manage', 'companies:create'],
    createdBy: actor._id,
  });
  await AuthorizationAssignment.create([
    {
      userId: actor._id,
      companyId: company._id,
      roleKey: 'admin',
      actorId: actor._id,
    },
    {
      userId: client._id,
      companyId: company._id,
      roleKey: 'client',
      actorId: actor._id,
    },
    {
      userId: employee._id,
      companyId: company._id,
      roleKey: 'employee',
      actorId: actor._id,
    },
  ]);
});

after(async () => {
  await mongoose.disconnect();
  await replicaSet.stop();
});

test('parameter list resolves multiple sources only when they belong to the same company', async () => {
  const { default: ExternalDb } = await import('../models/externalDbModel.js');
  const { resolveVirtualParamListCompany } = await import('../middlewares/authorization.js');
  const [first, second, unrelated, missing] = Array.from({ length: 4 }, () => new mongoose.Types.ObjectId());
  await ExternalDb.collection.insertMany([
    { _id: first, companyId: company._id },
    { _id: second, companyId: company._id },
    { _id: unrelated, companyId: new mongoose.Types.ObjectId() },
  ]);
  const resolve = (query: { externalDbIds?: string[]; externalDbId?: string }) =>
    resolveVirtualParamListCompany({ query, validated: { query }, params: {}, baseUrl: '/virtual-params' } as Request);

  assert.equal(await resolve({ externalDbIds: [String(first), String(second), String(first).toUpperCase()] }), String(company._id));
  assert.equal(await resolve({ externalDbId: String(first) }), String(company._id));
  await assert.rejects(resolve({ externalDbIds: [String(first), String(unrelated)] }), { status: 403 });
  await assert.rejects(resolve({ externalDbIds: [String(first), String(missing)] }), { status: 404 });
});

test('company-scoped permissions are deny-by-default and matrix revisions take effect immediately', async () => {
  const policy = await authorization.getPolicyResponse();
  assert.ok(policy.roles.some(role => role.key === 'analyst' && role.name === 'Analista'));
  assert.deepEqual(
    policy.roles.map(role => [role.key, role.hierarchyLevel]),
    [['admin', 4], ['client', 3], ['employee', 2], ['analyst', 1]]
  );
  const analystGrants = policy.grants.filter(grant => grant.roleKey === 'analyst');
  assert.ok(analystGrants.length > 0);
  assert.ok(analystGrants.every(grant =>
    grant.actionKey === 'read' || (grant.resourceKey === 'report' && grant.actionKey === 'run')
  ));
  const analyst = await User.create({
    name: 'Analyst',
    email: 'analyst@example.com',
    passwordHash: 'test',
    provider: 'local',
    emailVerified: true,
    companyIds: [],
  });
  await AuthorizationAssignment.create({
    userId: analyst._id,
    companyId: company._id,
    roleKey: 'analyst',
    actorId: actor._id,
  });
  assert.equal(await authorization.hasCompanyPermission(
    String(analyst._id), String(company._id), 'report', 'read'
  ), true);
  assert.equal(await authorization.hasCompanyPermission(
    String(analyst._id), String(company._id), 'report', 'run'
  ), true);
  assert.equal(await authorization.hasCompanyPermission(
    String(analyst._id), String(company._id), 'report', 'export'
  ), false);
  assert.equal(await authorization.hasCompanyPermission(
    String(analyst._id), String(company._id), 'report_template', 'create'
  ), false);
  assert.equal(await authorization.hasCompanyPermission(
    String(analyst._id), String(company._id), 'report_snapshot', 'create'
  ), false);
  assert.equal(await authorization.hasCompanyPermission(
    String(analyst._id), String(company._id), 'virtual_parameter', 'create'
  ), false);
  assert.equal(await authorization.hasCompanyPermission(
    String(analyst._id), String(company._id), 'data_source', 'sync'
  ), false);

  const analystCapabilities = [
    ...policy.grants,
    { roleKey: 'analyst', resourceKey: 'report_template', actionKey: 'create' },
    { roleKey: 'analyst', resourceKey: 'report_snapshot', actionKey: 'create' },
  ];
  await authorization.updatePolicy(String(actor._id), policy.revision, analystCapabilities);
  assert.equal(await authorization.hasCompanyPermission(
    String(analyst._id), String(company._id), 'report_template', 'create'
  ), true);
  assert.equal(await authorization.hasCompanyPermission(
    String(analyst._id), String(company._id), 'report_snapshot', 'create'
  ), true);

  assert.equal(
    await authorization.hasCompanyPermission(
      String(client._id),
      String(company._id),
      'virtual_parameter',
      'create'
    ),
    true
  );
  assert.equal(
    await authorization.hasCompanyPermission(
      String(client._id),
      String(company._id),
      'virtual_parameter',
      'update'
    ),
    false
  );
  assert.equal(
    await authorization.hasCompanyPermission(
      String(employee._id),
      String(company._id),
      'virtual_parameter',
      'read'
    ),
    false
  );
  assert.equal(
    await authorization.hasCompanyPermission(
      String(employee._id),
      new mongoose.Types.ObjectId().toString(),
      'report',
      'run'
    ),
    false
  );

  const activePolicy = await authorization.getPolicyResponse();
  const withoutEmployeeExport = activePolicy.grants.filter(
    grant => !(grant.roleKey === 'employee' && grant.resourceKey === 'report' && grant.actionKey === 'export')
  );
  const changed = await authorization.updatePolicy(
    String(actor._id),
    activePolicy.revision,
    withoutEmployeeExport
  );
  assert.equal(
    await authorization.hasCompanyPermission(
      String(employee._id),
      String(company._id),
      'report',
      'export'
    ),
    false
  );
  assert.equal(
    await authorization.hasCompanyPermission(
      String(employee._id),
      String(company._id),
      'report',
      'run'
    ),
    true
  );
  assert.equal(changed.revision, activePolicy.revision + 1);

  await assert.rejects(
    authorization.updatePolicy(String(actor._id), activePolicy.revision, activePolicy.grants),
    (error: { status?: number }) => error.status === 409
  );
  const restored = await authorization.restorePolicyRevision(
    String(actor._id),
    policy.revision,
    changed.revision
  );
  assert.equal(restored.revision, changed.revision + 1);
  assert.equal(
    await authorization.hasCompanyPermission(
      String(employee._id),
      String(company._id),
      'report',
      'export'
    ),
    true
  );
});

test('new accounts start without tenant access or a global role', async () => {
  const user = await userService.createUnassignedUser(
    'self-register@example.com',
    'Self Register',
    'Q7!river-Lamp-84'
  );
  assert.equal(user.emailVerified, false);
  assert.deepEqual(user.companyIds, []);
  assert.equal('roles' in user.toObject(), false);
  assert.equal(
    await AuthorizationAssignment.exists({ userId: user._id }),
    null
  );

  const managedUser = await userService.createUnassignedUser(
    'managed-user@example.com',
    'Managed User',
    'Q7!river-Lamp-84',
    { emailVerified: true }
  );
  assert.equal(managedUser.emailVerified, true);
  assert.deepEqual(managedUser.companyIds, []);
  assert.equal(await AuthorizationAssignment.exists({ userId: managedUser._id }), null);
});

test('managed user listing supports server-side pagination', async () => {
  const page = await userService.listManagedUsers('example.com', 1, 2);

  assert.equal(page.pagination.page, 1);
  assert.equal(page.pagination.limit, 2);
  assert.equal(page.data.length, 2);
  assert.ok(page.pagination.totalItems >= 2);
  assert.equal(
    page.pagination.totalPages,
    Math.max(1, Math.ceil(page.pagination.totalItems / page.pagination.limit))
  );
  assert.equal(page.pagination.hasPrevPage, false);
  assert.equal(page.pagination.hasNextPage, page.pagination.totalPages > 1);
});

test('managed user deletion is authorized and protects the last company admin', async () => {
  const removableCompany = await Company.create({ name: 'Removable User Company' });
  const removableUser = await User.create({
    name: 'Removable User',
    email: 'removable-user@example.com',
    passwordHash: 'test',
    provider: 'local',
    emailVerified: true,
    companyIds: [],
  });
  await AuthorizationAssignment.create([
    {
      userId: actor._id,
      companyId: removableCompany._id,
      roleKey: 'admin',
      actorId: actor._id,
    },
    {
      userId: removableUser._id,
      companyId: removableCompany._id,
      roleKey: 'employee',
      actorId: actor._id,
    },
  ]);

  await authorization.deleteManagedUser(String(actor._id), String(removableUser._id));
  assert.equal(await User.exists({ _id: removableUser._id }), null);
  assert.equal(
    await AuthorizationAssignment.exists({ userId: removableUser._id }),
    null
  );
  assert.ok(
    await AuthorizationAssignmentAudit.exists({
      targetUserId: removableUser._id,
      companyId: removableCompany._id,
      action: 'revoke',
    })
  );

  const protectedCompany = await Company.create({ name: 'Protected User Company' });
  const protectedUser = await User.create({
    name: 'Protected User',
    email: 'protected-user@example.com',
    passwordHash: 'test',
    provider: 'local',
    emailVerified: true,
    companyIds: [],
  });
  await AuthorizationAssignment.create({
    userId: protectedUser._id,
    companyId: protectedCompany._id,
    roleKey: 'admin',
    actorId: actor._id,
  });

  await assert.rejects(
    authorization.deleteManagedUser(String(actor._id), String(protectedUser._id)),
    (error: { status?: number }) => error.status === 409
  );
  assert.ok(await User.exists({ _id: protectedUser._id }));
  await assert.rejects(
    authorization.deleteManagedUser(String(actor._id), String(actor._id)),
    (error: { status?: number }) => error.status === 403
  );
});

test('company admins can choose a non-admin initial role and entrepreneurs can change existing non-admin roles', async () => {
  const isForbidden = (error: { status?: number }) => error.status === 403;
  const clientId = String(client._id);
  const companyId = String(company._id);
  const actorId = String(actor._id);
  const created = await authorization.createCompanyUser(
    actorId,
    companyId,
    'company-employee@example.com',
    'Company Employee',
    'analyst'
  );
  assert.equal(created.email, 'company-employee@example.com');
  assert.equal(created.emailVerified, false);
  assert.equal(created.passwordHash, null);
  assert.equal(
    await AuthorizationAssignment.findOne({
      userId: created._id,
      companyId: company._id,
    }        ).then(item => item?.roleKey),
    'analyst'
  );
  assert.deepEqual(
    await authorization.getCompanyIdsForUser(String(created._id)),
    [String(company._id)]
  );

  const policy = await authorization.getPolicyResponse();
  const changed = await authorization.updatePolicy(actorId, policy.revision, [
    ...policy.grants,
    ...['create', 'assign', 'delete'].map(actionKey => ({
      roleKey: 'client',
      resourceKey: 'company_membership',
      actionKey,
    })),
  ]);
  try {
    const createdId = String(created._id);
    await assert.rejects(
      authorization.createCompanyUser(actorId, companyId, 'admin-role@example.com', 'Admin Role', 'admin'),
      (error: { status?: number }) => error.status === 403
    );
    await assert.rejects(
      authorization.createCompanyUser(clientId, companyId, 'denied@example.com', 'Denied', 'analyst'),
      isForbidden
    );
    await assert.rejects(authorization.requireCompanyAssignmentAccess(clientId, companyId), isForbidden);
    await assert.rejects(authorization.assignCompanyUsers(clientId, companyId, [createdId], 'employee'), isForbidden);
    await assert.rejects(authorization.removeCompanyAssignment(clientId, companyId, actorId), isForbidden);
    await assert.rejects(authorization.setCompanyAssignment(clientId, companyId, actorId, 'employee'), isForbidden);
    await assert.rejects(authorization.setCompanyAssignment(clientId, companyId, createdId, 'admin'), isForbidden);
    const outsider = await User.findOne({ email: 'managed-user@example.com' }).orFail();
    await assert.rejects(
      authorization.setCompanyAssignment(clientId, companyId, String(outsider._id), 'employee'),
      (error: { status?: number }) => error.status === 404
    );
    await assert.rejects(
      authorization.setCompanyAssignment(clientId, String(new mongoose.Types.ObjectId()), createdId, 'client'),
      isForbidden
    );
    await assert.rejects(
      authorization.setCompanyAssignment(clientId, companyId, createdId, 'client'),
      isForbidden
    );
    const employeeUpdate = await authorization.setCompanyAssignment(clientId, companyId, createdId, 'employee');
    assert.equal(employeeUpdate.roleKey, 'employee');
    const analystUpdate = await authorization.setCompanyAssignment(clientId, companyId, createdId, 'analyst');
    assert.equal(analystUpdate.roleKey, 'analyst');
    await authorization.removeCompanyAssignment(clientId, companyId, createdId);
    assert.equal(await AuthorizationAssignment.exists({ userId: created._id, companyId: company._id }), null);
    assert.ok(await User.exists({ _id: created._id }));
    assert.ok(await AuthorizationAssignmentAudit.exists({
      actorId: client._id, targetUserId: created._id, companyId: company._id, action: 'change',
    }));
    assert.equal(await User.exists({ email: 'denied@example.com' }), null);
  } finally {
    await authorization.restorePolicyRevision(actorId, policy.revision, changed.revision);
  }
});

test('managed user membership options distinguish editable, protected and unrelated companies', async () => {
  const [available, readOnly, protectedCompany, unrelated] = await Company.create([
    { name: 'Membership Available' },
    { name: 'Membership Read Only' },
    { name: 'Membership Protected' },
    { name: 'Membership Unrelated' },
  ]);
  const actorId = String(actor._id);
  const userId = String(employee._id);
  await AuthorizationAssignment.create([
    { userId: actor._id, companyId: available._id, roleKey: 'admin', actorId },
    { userId: employee._id, companyId: readOnly._id, roleKey: 'employee', actorId },
    { userId: employee._id, companyId: protectedCompany._id, roleKey: 'admin', actorId },
  ]);

  const options = await authorization.listUserMembershipOptions(actorId, userId);
  const byId = new Map(options.map(option => [option.companyId, option]));
  assert.equal(byId.get(String(available._id))?.canAdd, true);
  assert.equal(byId.get(String(readOnly._id))?.canRemove, false);
  assert.equal(byId.get(String(protectedCompany._id))?.protectedLastAdmin, true);
  assert.equal(byId.has(String(unrelated._id)), false);
  assert.equal(byId.get(String(company._id))?.canRemove, true);
  await assert.rejects(authorization.listUserMembershipOptions(String(client._id), userId),
    (error: { status?: number }) => error.status === 403);

  await authorization.assignCompanyUsers(actorId, String(available._id), [userId], 'employee');
  await authorization.removeCompanyAssignment(actorId, String(available._id), userId);
  const memberships = await authorization.listManagedUserMemberships([userId]);
  assert.deepEqual(memberships.get(userId)?.map(item => item.companyName),
    [company.name, protectedCompany.name, readOnly.name]);
  assert.ok(await User.exists({ _id: userId }));
});

test('batch assignment is atomic and never overwrites existing roles', async () => {
  const targetCompany = await Company.create({ name: 'Batch Assignment Company' });
  const companyId = String(targetCompany._id);
  const actorId = String(actor._id);
  await AuthorizationAssignment.create({ userId: actor._id, companyId, roleKey: 'admin', actorId });
  const [first, second, third] = await User.create(
    ['a', 'b', 'c'].map(key => ({
      name: `Batch Candidate ${key}`, email: `batch-${key}@example.com`,
      passwordHash: 'test', provider: 'local', emailVerified: true, companyIds: [],
    }))
  );
  const expected = [String(first._id), String(second._id)];
  const result = await authorization.assignCompanyUsers(actorId, companyId, expected, 'employee');
  assert.deepEqual(result, expected.map(userId => ({ userId, companyId, roleKey: 'employee' })));
  assert.equal(await AuthorizationAssignmentAudit.countDocuments({ companyId, action: 'assign' }), 2);
  await assert.rejects(
    authorization.assignCompanyUsers(actorId, companyId, [String(third._id), ...expected], 'client'),
    (error: { status?: number }) => error.status === 409
  );
  assert.equal(await AuthorizationAssignment.countDocuments({ companyId, roleKey: 'employee' }), 2);
});

test('initial legacy Admin assignment requires one existing linked company and is audited', async () => {
  const legacyCompany = await Company.create({ name: 'Legacy Company' });
  const legacyAdmin = await User.create({
    name: 'Initial Admin',
    email: 'legacy-admin@example.com',
    passwordHash: 'test',
    provider: 'local',
    emailVerified: true,
    companyIds: [legacyCompany._id],
  });
  await PlatformAdmin.create({
    userId: legacyAdmin._id,
    capabilities: ['users:manage'],
    createdBy: legacyAdmin._id,
  });

  const assignment = await authorization.assignInitialLegacyCompanyAdmin(
    String(legacyAdmin._id),
    String(legacyCompany._id)
  );
  assert.equal(assignment.roleKey, 'admin');
  assert.ok(
    await AuthorizationAssignmentAudit.exists({
      actorId: legacyAdmin._id,
      targetUserId: legacyAdmin._id,
      companyId: legacyCompany._id,
      action: 'assign',
      newRoleKey: 'admin',
    })
  );
});

test('company assignments are independent, audited, and cannot remove the last admin', async () => {
  await authorization.setCompanyAssignment(
    String(actor._id),
    String(company._id),
    String(client._id),
    'employee'
  );
  assert.equal(
    await AuthorizationAssignment.findOne({
      userId: client._id,
      companyId: company._id,
    }).then(item => item?.roleKey),
    'employee'
  );

  const change = await AuthorizationAssignmentAudit.findOne({
    targetUserId: client._id,
    companyId: company._id,
    action: 'change',
  }).lean();
  assert.equal(change?.oldRoleKey, 'client');
  assert.equal(change?.newRoleKey, 'employee');

  await assert.rejects(
    authorization.removeCompanyAssignment(
      String(actor._id),
      String(company._id),
      String(actor._id)
    ),
    (error: { status?: number }) => error.status === 409
  );
  await assert.rejects(
    authorization.setCompanyAssignment(
      String(actor._id),
      String(company._id),
      String(employee._id),
      'admin'
    ),
    (error: { status?: number }) => error.status === 403
  );
});
