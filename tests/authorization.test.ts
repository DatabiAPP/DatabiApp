import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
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

test('company-scoped permissions are deny-by-default and matrix revisions take effect immediately', async () => {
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

  const policy = await authorization.getPolicyResponse();
  const withoutEmployeeExport = policy.grants.filter(
    grant => !(grant.roleKey === 'employee' && grant.resourceKey === 'report' && grant.actionKey === 'export')
  );
  const changed = await authorization.updatePolicy(
    String(actor._id),
    policy.revision,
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
  assert.equal(changed.revision, policy.revision + 1);

  await assert.rejects(
    authorization.updatePolicy(String(actor._id), policy.revision, policy.grants),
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
