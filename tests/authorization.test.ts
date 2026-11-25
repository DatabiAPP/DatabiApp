import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import express, { type Request } from 'express';
import { once } from 'node:events';
import mongoose from 'mongoose';
import type { AddressInfo } from 'node:net';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);

const replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
await mongoose.connect(replicaSet.getUri(), { dbName: 'authorization' });

const {
  AuthorizationAssignment,
  AuthorizationAssignmentAudit,
  AuthorizationPolicy,
  PlatformAdmin,
} = await import('../models/authorizationModels.js');
const ExternalDb = (await import('../models/externalDbModel.js')).default;
const { ReportTemplate } = await import('../models/reportTemplateModel.js');
const { ReportSnapshot } = await import('../models/reportSnapshotModel.js');
const { UserViewPreference } = await import('../models/userViewPreferenceModel.js');
const { Company } = await import('../models/companyModel.js');
const { User } = await import('../models/userModel.js');
const authorization = await import('../services/authorizationService.js');
const authentication = await import('../services/authService.js');
const companyService = await import('../services/companyService.js');
const { companyAuthorizationFacade } = await import('../services/companyAuthorizationFacade.js');
const reportTemplateService = await import('../services/reportTemplateService.js');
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
  const { resolveVirtualParamListCompany } = await import('../middlewares/authorization.js');
  const [first, second, unrelated, missing] = Array.from({ length: 4 }, () => new mongoose.Types.ObjectId());
  await ExternalDb.collection.insertMany([
    { _id: first, companyId: company._id },
    { _id: second, companyId: company._id },
    { _id: unrelated, companyId: new mongoose.Types.ObjectId() },
  ]);
  const authorize = async (query: { externalDbIds?: string[]; externalDbId?: string }) => {
    const target = await resolveVirtualParamListCompany({
      query,
      validated: { query },
      params: {},
      baseUrl: '/virtual-params',
    } as Request);
    assert.ok(target);
    return companyAuthorizationFacade.authorize({
      actorId: String(actor._id),
      target,
      requirement: {
        kind: 'one',
        permission: { resource: 'virtual_parameter', action: 'read' },
      },
    });
  };

  assert.deepEqual(
    await authorize({
      externalDbIds: [String(first), String(second), String(first).toUpperCase()],
    }),
    { companyId: String(company._id) }
  );
  assert.deepEqual(await authorize({ externalDbId: String(first) }), {
    companyId: String(company._id),
  });
  await assert.rejects(
    authorize({ externalDbIds: [String(first), String(unrelated)] }),
    (error: { status?: number }) => error.status === 403
  );
  await assert.rejects(
    authorize({ externalDbIds: [String(first), String(missing)] }),
    (error: { status?: number }) => error.status === 404
  );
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
  assert.equal(await authorization.hasCompanyPermission(
    String(actor._id), String(company._id), 'company_settings', 'update'
  ), true);
  assert.equal(await authorization.hasCompanyPermission(
    String(client._id), String(company._id), 'company_settings', 'read'
  ), true);
  assert.equal(await authorization.hasCompanyPermission(
    String(client._id), String(company._id), 'company_settings', 'update'
  ), true);
  assert.equal(await authorization.hasCompanyPermission(
    String(employee._id), String(company._id), 'company_settings', 'read'
  ), true);
  assert.equal(await authorization.hasCompanyPermission(
    String(employee._id), String(company._id), 'company_settings', 'update'
  ), false);
  assert.equal(await authorization.hasCompanyPermission(
    String(analyst._id), String(company._id), 'company_settings', 'read'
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
  const secondRemovableCompany = await Company.create({ name: 'Second Removable User Company' });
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
    {
      userId: removableUser._id,
      companyId: secondRemovableCompany._id,
      roleKey: 'analyst',
      actorId: actor._id,
    },
  ]);
  const removableSource = await ExternalDb.create({
    name: 'Removable User Preference Source',
    endpointUrl: 'https://removable-user-source.example.com',
    companyId: removableCompany._id,
  });
  await UserViewPreference.create({
    userId: removableUser._id,
    externalDbId: removableSource._id,
    viewType: 'report',
    viewKey: 'sales',
    hiddenColumnKeys: ['total'],
  });

  await authorization.deleteManagedUser(String(actor._id), String(removableUser._id));
  assert.equal(await User.exists({ _id: removableUser._id }), null);
  assert.equal(
    await AuthorizationAssignment.exists({ userId: removableUser._id }),
    null
  );
  assert.equal(
    await UserViewPreference.exists({ userId: removableUser._id }),
    null
  );
  const companyAssignments = await authorization.listCompanyAssignments(
    String(removableCompany._id)
  );
  assert.ok(
    companyAssignments.every(assignment => assignment.userId !== String(removableUser._id))
  );
  assert.deepEqual(
    await authorization.listCompanyAssignments(String(secondRemovableCompany._id)),
    []
  );
  assert.ok(
    await AuthorizationAssignmentAudit.exists({
      targetUserId: removableUser._id,
      companyId: removableCompany._id,
      action: 'revoke',
    })
  );
  assert.ok(
    await AuthorizationAssignmentAudit.exists({
      targetUserId: removableUser._id,
      companyId: secondRemovableCompany._id,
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

test('company authorization facade resolves owned targets and evaluates permission requirements', async () => {
  const secondCompany = await Company.create({ name: 'Facade Company B' });
  const analyst = await User.create({
    name: 'Facade Analyst',
    email: 'facade-analyst@example.com',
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
  const [sourceA, sourceB] = await ExternalDb.create([
    {
      name: 'Facade Source A',
      endpointUrl: 'https://source-a.example.com',
      companyId: company._id,
    },
    {
      name: 'Facade Source B',
      endpointUrl: 'https://source-b.example.com',
      companyId: secondCompany._id,
    },
  ]);
  const templateA = await ReportTemplate.create({
    companyId: company._id,
    name: 'Facade Template A',
    module: 'reports',
    reportKey: 'sales',
    externalDbId: sourceA._id,
    filters: {},
    createdBy: actor._id,
  });
  const templateB = await ReportTemplate.create({
    companyId: secondCompany._id,
    name: 'Facade Template B',
    module: 'reports',
    reportKey: 'sales',
    externalDbId: sourceB._id,
    filters: {},
    createdBy: actor._id,
  });
  const actorId = String(analyst._id);
  const companyId = String(company._id);

  assert.equal(
    String(
      await reportTemplateService
        .getTemplate(String(templateA._id), companyId)
        .then(template => template._id)
    ),
    String(templateA._id)
  );
  await assert.rejects(
    reportTemplateService.getTemplate(String(templateA._id), String(secondCompany._id)),
    (error: { status?: number }) => error.status === 403
  );
  assert.deepEqual(
    await companyAuthorizationFacade.authorize({
      actorId,
      target: {
        kind: 'ownedResources',
        references: [{ kind: 'externalDb', id: String(sourceA._id) }],
        requestedCompanyId: companyId,
      },
      requirement: {
        kind: 'anyOf',
        permissions: [
          { resource: 'report', action: 'export' },
          { resource: 'report', action: 'run' },
        ],
      },
    }),
    { companyId }
  );
  await assert.rejects(
    companyAuthorizationFacade.authorize({
      actorId,
      target: { kind: 'company', companyId },
      requirement: {
        kind: 'allOf',
        permissions: [
          { resource: 'report', action: 'export' },
          { resource: 'report', action: 'run' },
        ],
      },
    }),
    (error: { status?: number }) => error.status === 403
  );
  await assert.rejects(
    companyAuthorizationFacade.authorize({
      actorId: 'not-an-object-id',
      target: {
        kind: 'ownedResources',
        references: [
          { kind: 'externalDb', id: String(sourceA._id) },
          { kind: 'reportTemplate', id: String(templateB._id) },
        ],
      },
      requirement: { kind: 'one', permission: { resource: 'report', action: 'run' } },
    }),
    (error: { status?: number }) => error.status === 403
  );
  await assert.rejects(
    companyAuthorizationFacade.authorize({
      actorId: 'not-an-object-id',
      target: {
        kind: 'ownedResources',
        references: [{ kind: 'externalDb', id: String(sourceA._id) }],
        requestedCompanyId: String(secondCompany._id),
      },
      requirement: { kind: 'one', permission: { resource: 'report', action: 'run' } },
    }),
    (error: { status?: number }) => error.status === 403
  );
  await assert.rejects(
    companyAuthorizationFacade.authorize({
      actorId: 'not-an-object-id',
      target: {
        kind: 'ownedResources',
        references: [{ kind: 'externalDb', id: new mongoose.Types.ObjectId().toString() }],
      },
      requirement: { kind: 'one', permission: { resource: 'report', action: 'run' } },
    }),
    (error: { status?: number }) => error.status === 404
  );
  await assert.rejects(
    companyAuthorizationFacade.authorize({
      actorId,
      target: { kind: 'company', companyId },
      requirement: { kind: 'one', permission: { resource: 'report', action: 'create' } },
    }),
    (error: { status?: number }) => error.status === 400
  );

  const snapshot = await ReportSnapshot.create({
    companyId: company._id,
    requestedBy: analyst._id,
    reportKey: 'sales',
    externalDbId: sourceA._id,
    reportName: 'Sales',
    filters: {},
    visibleColumns: [],
    format: 'xlsx',
    status: 'completed',
  });
  const crossCompanySnapshot = await ReportSnapshot.create({
    companyId: secondCompany._id,
    requestedBy: actor._id,
    reportKey: 'sales',
    externalDbId: sourceB._id,
    reportName: 'Sales B',
    filters: {},
    visibleColumns: [],
    format: 'xlsx',
    status: 'completed',
  });
  const multiTenantUser = await User.create({
    name: 'Multi-tenant user',
    email: 'multi-tenant@example.com',
    passwordHash: 'test',
    provider: 'local',
    emailVerified: true,
    companyIds: [],
  });
  await AuthorizationAssignment.create([
    {
      userId: multiTenantUser._id,
      companyId: company._id,
      roleKey: 'employee',
      actorId: actor._id,
    },
    {
      userId: multiTenantUser._id,
      companyId: secondCompany._id,
      roleKey: 'analyst',
      actorId: actor._id,
    },
  ]);
  let routeSession = {
    user: {
      id: actorId,
      email: analyst.email,
      name: analyst.name,
      companyIds: [],
      provider: 'local',
    },
    expiresAt: new Date().toISOString(),
    provider: 'local',
  };
  const app = express();
  app.use(express.json());
  app.use((_req, _res, next) => {
    Object.assign(_req, { authSession: routeSession });
    next();
  });
  const { default: reportTemplateRoutes } = await import('../routes/reportTemplateRoutes.js');
  const { default: reportRoutes } = await import('../routes/reportRoutes.js');
  const { getCompanyPermissions } = await import('../controllers/authorizationController.js');
  const { validateRequest } = await import('../middlewares/validateRequest.js');
  const { authorizationSchemas } = await import('../schemas/authorization.js');
  app.use('/report-templates', reportTemplateRoutes);
  app.use('/reports/templates', reportTemplateRoutes);
  app.use('/reports', reportRoutes);
  app.get(
    '/authorization/permissions',
    validateRequest(authorizationSchemas.companyId),
    getCompanyPermissions
  );
  app.use((error, _req, res, _next) => {
    const status =
      typeof error === 'object' &&
      error !== null &&
      'status' in error &&
      typeof error.status === 'number'
        ? error.status
        : 500;
    res.status(status).json({ error: 'request failed' });
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not bind a TCP port');
  const baseUrl = `http://127.0.0.1:${(address as AddressInfo).port}`;

  try {
    for (const route of [
      `/report-templates/${templateA._id}`,
      `/reports/templates/${templateA._id}`,
    ]) {
      const response = await fetch(`${baseUrl}${route}`);
      assert.equal(response.status, 200);
    }

    const conflictingCompany = await fetch(
      `${baseUrl}/report-templates/${templateA._id}?companyId=${secondCompany._id}`
    );
    assert.equal(conflictingCompany.status, 403);

    const snapshotMetadata = await fetch(
      `${baseUrl}/report-templates/snapshots/${snapshot._id}`
    );
    assert.equal(snapshotMetadata.status, 200);
    const snapshotDownload = await fetch(
      `${baseUrl}/report-templates/snapshots/${snapshot._id}/download`
    );
    assert.equal(snapshotDownload.status, 403);
    const crossCompanySnapshotRead = await fetch(
      `${baseUrl}/report-templates/snapshots/${crossCompanySnapshot._id}`
    );
    assert.equal(crossCompanySnapshotRead.status, 403);
    const crossCompanySnapshotDownload = await fetch(
      `${baseUrl}/report-templates/snapshots/${crossCompanySnapshot._id}/download`
    );
    assert.equal(crossCompanySnapshotDownload.status, 403);

    const snapshotsBeforeDeniedCreate = await ReportSnapshot.countDocuments({
      companyId: company._id,
    });
    const snapshotCreate = await fetch(`${baseUrl}/report-templates/snapshots`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        format: 'xlsx',
        reportKey: 'sales',
        externalDbId: String(sourceA._id),
      }),
    });
    assert.equal(snapshotCreate.status, 403);
    assert.equal(
      await ReportSnapshot.countDocuments({ companyId: company._id }),
      snapshotsBeforeDeniedCreate
    );

    const reportExport = await fetch(`${baseUrl}/reports/sales/export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ externalDbId: String(sourceA._id) }),
    });
    assert.equal(reportExport.status, 403);

    routeSession = {
      user: {
        id: String(multiTenantUser._id),
        email: multiTenantUser.email,
        name: multiTenantUser.name,
        companyIds: [String(company._id), String(secondCompany._id)],
        provider: 'local',
      },
      expiresAt: new Date().toISOString(),
      provider: 'local',
    };
    const permissionsAResponse = await fetch(
      `${baseUrl}/authorization/permissions?companyId=${company._id}`
    );
    const permissionsBResponse = await fetch(
      `${baseUrl}/authorization/permissions?companyId=${secondCompany._id}`
    );
    assert.equal(permissionsAResponse.status, 200);
    assert.equal(permissionsBResponse.status, 200);
    const permissionsA = await permissionsAResponse.json();
    const permissionsB = await permissionsBResponse.json();
    assert.equal(permissionsA.companyId, String(company._id));
    assert.equal(permissionsB.companyId, String(secondCompany._id));
    assert.ok(
      permissionsA.permissions.some(
        (permission: { resource: string; action: string }) =>
          permission.resource === 'report' && permission.action === 'export'
      )
    );
    assert.ok(
      !permissionsB.permissions.some(
        (permission: { resource: string; action: string }) =>
          permission.resource === 'report' && permission.action === 'export'
      )
    );
    assert.match(permissionsAResponse.headers.get('cache-control') ?? '', /no-store/);
  } finally {
    const closed = once(server, 'close');
    server.close();
    await closed;
  }
});

test('company authorization facade fails closed when active policy storage is unavailable', async context => {
  const policyError = new Error('injected active-policy failure');
  context.mock.method(AuthorizationPolicy, 'findById', () => ({
    lean: () => ({ exec: async () => { throw policyError; } }),
  }));
  await assert.rejects(
    companyAuthorizationFacade.authorize({
      actorId: String(client._id),
      target: { kind: 'company', companyId: String(company._id) },
      requirement: { kind: 'one', permission: { resource: 'report', action: 'run' } },
    }),
    error => error === policyError
  );
});

test('platform membership manager assigns company roles globally without tenant role inheritance', async () => {
  const [companyA, companyB] = await Company.create([
    { name: 'Platform Membership Company A' },
    { name: 'Platform Membership Company B' },
  ]);
  const platformOwner = await User.create({
    name: 'Platform Owner',
    email: 'platform-owner-membership@example.com',
    passwordHash: 'test',
    provider: 'local',
    emailVerified: true,
    companyIds: [],
  });
  const targetUser = await User.create({
    name: 'Cross-company Member',
    email: 'cross-company-member@example.com',
    passwordHash: 'test',
    provider: 'local',
    emailVerified: true,
    companyIds: [],
  });
  await PlatformAdmin.create({
    userId: platformOwner._id,
    capabilities: ['users:manage', 'memberships:manage:any_company'],
    createdBy: actor._id,
  });
  await AuthorizationAssignment.create({
    userId: actor._id,
    companyId: companyA._id,
    roleKey: 'admin',
    actorId: actor._id,
  });

  const platformOwnerId = String(platformOwner._id);
  const targetUserId = String(targetUser._id);
  const companyAId = String(companyA._id);
  const companyBId = String(companyB._id);
  const membershipOptions = await authorization.listUserMembershipOptions(
    platformOwnerId,
    targetUserId
  );
  const optionByCompany = new Map(membershipOptions.map(option => [option.companyId, option]));
  for (const companyId of [companyAId, companyBId]) {
    const option = optionByCompany.get(companyId);
    assert.ok(option?.canAdd);
    assert.ok(option.assignableRoles.some(role => role.key === 'admin'));
  }
  assert.deepEqual(
    await authorization.getPlatformCapabilities(platformOwnerId),
    ['users:manage', 'memberships:manage:any_company']
  );

  await authorization.assignCompanyUsers(platformOwnerId, companyAId, [targetUserId], 'admin');
  await authorization.assignCompanyUsers(platformOwnerId, companyBId, [targetUserId], 'employee');
  const [permissionsA, permissionsB] = await Promise.all([
    authorization.getEffectivePermissions(targetUserId, companyAId),
    authorization.getEffectivePermissions(targetUserId, companyBId),
  ]);
  assert.ok(
    permissionsA.permissions.some(
      permission =>
        permission.resource === 'company_settings' && permission.action === 'delete'
    )
  );
  assert.ok(
    !permissionsB.permissions.some(
      permission =>
        permission.resource === 'company_settings' && permission.action === 'delete'
    )
  );

  await authorization.setCompanyAssignment(
    platformOwnerId,
    companyBId,
    targetUserId,
    'analyst'
  );
  const analystPermissions = await authorization.getEffectivePermissions(targetUserId, companyBId);
  assert.ok(
    analystPermissions.permissions.some(
      permission => permission.resource === 'report' && permission.action === 'run'
    )
  );
  assert.ok(
    !analystPermissions.permissions.some(
      permission => permission.resource === 'report' && permission.action === 'export'
    )
  );
  await authorization.removeCompanyAssignment(platformOwnerId, companyBId, targetUserId);
  await authorization.removeCompanyAssignment(platformOwnerId, companyAId, targetUserId);
  await assert.rejects(
    authorization.removeCompanyAssignment(platformOwnerId, companyAId, String(actor._id)),
    (error: { status?: number }) => error.status === 409
  );
  assert.equal(
    await AuthorizationAssignment.exists({ userId: targetUser._id, companyId: { $in: [companyA._id, companyB._id] } }),
    null
  );
});

test('account overview reports one role per company and keeps platform access separate', async () => {
  const [companyA, companyB] = await Company.create([
    { name: 'Account Overview Company A' },
    { name: 'Account Overview Company B' },
  ]);
  const accountUser = await User.create({
    name: 'Account Overview User',
    email: 'account-overview@example.com',
    passwordHash: 'test',
    provider: 'google',
    emailVerified: true,
    companyIds: [],
  });
  await AuthorizationAssignment.create([
    {
      userId: accountUser._id,
      companyId: companyA._id,
      roleKey: 'employee',
      actorId: actor._id,
    },
    {
      userId: accountUser._id,
      companyId: companyB._id,
      roleKey: 'analyst',
      actorId: actor._id,
    },
  ]);
  await PlatformAdmin.create({
    userId: accountUser._id,
    capabilities: ['users:manage', 'memberships:manage:any_company'],
    createdBy: actor._id,
  });

  const overview = await authentication.getAccountOverview(String(accountUser._id));
  assert.deepEqual(overview.user, {
    id: String(accountUser._id),
    name: 'Account Overview User',
    email: 'account-overview@example.com',
    provider: 'google',
    emailVerified: true,
    hasPassword: true,
  });
  assert.deepEqual(overview.memberships, [
    {
      companyId: String(companyA._id),
      companyName: 'Account Overview Company A',
      roleKey: 'employee',
      roleName: 'Empleado',
    },
    {
      companyId: String(companyB._id),
      companyName: 'Account Overview Company B',
      roleKey: 'analyst',
      roleName: 'Analista',
    },
  ]);
  assert.deepEqual(new Set(overview.platformCapabilities), new Set([
    'users:manage',
    'memberships:manage:any_company',
  ]));
});

test('company creation and profile updates persist the first business and keep company lists minimal', async () => {
  const business = {
    name: 'Profile Business',
    companyType: 'juridica' as const,
    phone: '22223333',
    idNumber: '31011234',
    economicActivity: 'Comercio',
    geo: { provinceId: 1, cantonId: 101, districtId: 10101 },
  };
  const created = await companyService.createCompanyForOperator(
    { name: 'Profile Group', business },
    String(actor._id)
  );
  const createdId = String(created._id);
  const stored = await Company.findById(createdId).lean();
  assert.equal(stored?.businesses[0].name, business.name);
  assert.equal(stored?.businesses[0].companyType, 1);
  assert.equal(stored?.businesses[0].phone, business.phone);
  assert.equal(stored?.businesses[0].idNumber, business.idNumber);
  assert.deepEqual(stored?.businesses[0].geo, business.geo);
  assert.ok(await AuthorizationAssignment.exists({
    userId: actor._id,
    companyId: created._id,
    roleKey: 'admin',
  }));

  await companyService.updateCompanyProfile(createdId, {
    name: 'Updated Profile Group',
    business: { ...business, name: 'Updated Profile Business', companyType: 'fisica' },
  });
  const updated = await Company.findById(createdId).lean();
  assert.equal(updated?.name, 'Updated Profile Group');
  assert.equal(updated?.businesses[0].name, 'Updated Profile Business');
  assert.equal(updated?.businesses[0].companyType, 0);

  assert.deepEqual(await companyService.getCompaniesByIds([createdId]), [{
    id: createdId,
    name: 'Updated Profile Group',
  }]);
});
