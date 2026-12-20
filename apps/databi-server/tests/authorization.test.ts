import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import express, { type Request } from 'express';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import mongoose from 'mongoose';
import type { AddressInfo } from 'node:net';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

process.env.SESSION_SECRET ??= randomBytes(32).toString('hex');
process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);

const replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
process.env.TENANT_CLUSTER_URI = replicaSet.getUri();
await mongoose.connect(replicaSet.getUri(), { dbName: 'authorization' });

const {
  AuthorizationAssignment,
  PlatformAdmin,
  getCompanyAuthorizationPolicyModel,
} = await import('../models/authorizationModels.js');
const ExternalDb = (await import('../models/externalDbModel.js')).default;
const { ReportTemplate } = await import('../models/reportTemplateModel.js');
const { ReportSnapshot } = await import('../models/reportSnapshotModel.js');
const { UserViewPreference } = await import('../models/userViewPreferenceModel.js');
const { getCompanyLogModels } = await import('../services/logService.js');
const { decryptLogName } = await import('../utils/encryptationUtils.js');
const { MultiDbManager } = await import('../utils/multiDbManager.js');
const { defaultTenantDbName, getTenantConnection } = await import('../utils/tenantConnection.js');
async function companyLogEvents(
  companyId: string,
  filter: Record<string, unknown>,
  expectedCount = 1,
  existingModels?: Awaited<ReturnType<typeof getCompanyLogModels>>['models']
) {
  const { models } = existingModels ? { models: existingModels } : await getCompanyLogModels(companyId);
  let events = await models.LogEvent.find(filter).lean().exec();
  for (let attempt = 0; events.length < expectedCount && attempt < 40; attempt += 1) {
    await delay(25);
    events = await models.LogEvent.find(filter).lean().exec();
  }
  return events;
}
async function assignmentEvents(input: {
  companyId: unknown; action: string; targetUserId?: unknown; actorId?: unknown; newRoleKey?: string;
}, expectedCount = 1) {
  const filter = {
    category: 'users',
    actionCode: `company_membership.${input.action}`,
    ...(input.targetUserId ? { 'entity.id': String(input.targetUserId) } : {}),
    ...(input.actorId ? { 'actor.id': String(input.actorId) } : {}),
    ...(input.newRoleKey ? { 'changes.after': input.newRoleKey } : {}),
  };
  return companyLogEvents(String(input.companyId), filter, expectedCount);
}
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
  await authorization.getPolicyResponse(String(company._id));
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
  await MultiDbManager.getInstance().closeAll();
  await mongoose.disconnect();
  await replicaSet.stop();
});

test('company admins manage delegated roles only inside the owning company and cannot delete assigned roles', async context => {
  const [first, second] = await Company.create([{ name: 'Role tenant A' }, { name: 'Role tenant B' }]);
  const companyId = String(first._id);
  const otherId = String(second._id);
  const adminId = String(employee._id);
  const memberId = String(client._id);
  context.after(async () => {
    await companyService.deleteCompany(companyId, adminId);
    await companyService.deleteCompany(otherId, adminId);
  });
  await AuthorizationAssignment.create([
    { userId: adminId, companyId, roleKey: 'admin' },
    { userId: adminId, companyId: otherId, roleKey: 'admin' },
    { userId: memberId, companyId, roleKey: 'analyst' },
    { userId: memberId, companyId: otherId, roleKey: 'analyst' },
  ]);
  const allowed = [{ resourceKey: 'report', actionKey: 'read' }];
  const role = await authorization.createCompanyRole(adminId, companyId, 'Consulta de ventas', allowed);
  assert.deepEqual((await authorization.listCompanyRoles(companyId)).find(item => item.key === role.key), role);
  assert.ok(!(await authorization.listCompanyRoles(otherId)).some(item => item.key === role.key));
  assert.ok(!(await authorization.getPolicyResponse(otherId)).roles.some(item => item.key === role.key));
  await authorization.setCompanyAssignment(adminId, companyId, memberId, role.key);
  assert.deepEqual((await authorization.getEffectivePermissions(memberId, companyId)).permissions, [
    { resource: 'report', action: 'read' },
  ]);
  await assert.rejects(authorization.setCompanyAssignment(adminId, otherId, memberId, role.key));
  await assert.rejects(authorization.createCompanyRole(memberId, companyId, 'Otro', allowed));
  await assert.rejects(authorization.createCompanyRole(adminId, companyId, 'Control de usuarios', [
    { resourceKey: 'company_membership', actionKey: 'assign' },
  ]));
  const updatedPermissions = [{ resourceKey: 'report', actionKey: 'run' }];
  const denied = (error: { status?: number }) => error.status === 403;
  const notFound = (error: { status?: number }) => error.status === 404;
  await assert.rejects(authorization.updateCompanyRole(memberId, companyId, role.key, 'No', updatedPermissions), denied);
  await assert.rejects(authorization.updateCompanyRole(adminId, otherId, role.key, 'No', updatedPermissions), notFound);
  await assert.rejects(authorization.deleteCompanyRole(adminId, companyId, 'analyst'), notFound);
  await assert.rejects(authorization.deleteCompanyRole(adminId, otherId, role.key), notFound);
  await assert.rejects(authorization.deleteCompanyRole(memberId, companyId, role.key), denied);
  await assert.rejects(authorization.deleteCompanyRole(adminId, companyId, role.key),
    (error: { status?: number }) => error.status === 409
  );
  await authorization.updateCompanyRole(adminId, companyId, role.key, 'Ejecutar ventas', updatedPermissions);
  assert.deepEqual((await authorization.listCompanyRoles(companyId)).find(item => item.key === role.key),
    { ...role, name: 'Ejecutar ventas', permissions: updatedPermissions }
  );
  assert.deepEqual((await authorization.getEffectivePermissions(memberId, companyId)).permissions,
    [{ resource: 'report', action: 'run' }]
  );
  await authorization.setCompanyAssignment(adminId, companyId, memberId, 'analyst');
  await authorization.deleteCompanyRole(adminId, companyId, role.key);
  assert.ok(!(await authorization.listCompanyRoles(companyId)).some(item => item.key === role.key));
});

test('policy responses require a valid company', async () => {
  await assert.rejects(authorization.getPolicyResponse(''), (error: { status?: number }) => error.status === 400);
});

test('legacy seller scope no longer restricts reports, while company access remains enforced', async context => {
  const { getTenantConnection } = await import('../utils/tenantConnection.js');
  const { default: DynamicModelRegistry } = await import('../utils/dynamicModelRegistry.js');
  const { executeReport, getAvailableReports, getReportComparisonOptions } = await import('../services/reportService.js');
  const previousUri = process.env.TENANT_CLUSTER_URI;
  process.env.TENANT_CLUSTER_URI = replicaSet.getUri();
  context.after(() => {
    if (previousUri === undefined) delete process.env.TENANT_CLUSTER_URI;
    else process.env.TENANT_CLUSTER_URI = previousUri;
  });
  const dataDbName = 'seller_scope_tests';
  const tenant = await Company.create({ name: 'Seller scope', dataDbName });
  const companyId = String(tenant._id);
  const adminId = String(actor._id);
  const memberId = String(client._id);
  await AuthorizationAssignment.create([
    { userId: adminId, companyId, roleKey: 'admin' },
    { userId: memberId, companyId, roleKey: 'client' },
  ]);
  const tables = ['Invoice', 'SalesReceipt', 'CreditMemo'].map(name => ({ name }));
  const fixture = { companyId, endpointUrl: 'https://source.example.com/', tables };
  const [assigned, other, unrelated] = await ExternalDb.create([
    { ...fixture, name: 'HQ' },
    { ...fixture, name: 'Other branch' },
    { ...fixture, companyId: new mongoose.Types.ObjectId(), name: 'Unrelated source' },
  ]);
  context.after(async () => {
    await ExternalDb.deleteMany({ companyId });
    await ExternalDb.deleteOne({ _id: unrelated._id });
    await companyService.deleteCompany(companyId, adminId);
  });
  const externalDbId = String(assigned._id);
  await Company.updateOne({ _id: tenant._id }, { $set: { externalDbs: [assigned._id, other._id] } });
  await AuthorizationAssignment.collection.updateOne(
    { userId: client._id, companyId: tenant._id },
    { $set: { salesScope: { externalDbId: assigned._id, salesRepId: 'rep-a' } } }
  );
  const registry = DynamicModelRegistry.getInstance();
  const connection = await getTenantConnection(dataDbName).asPromise();
  context.after(() => connection.close());
  const seed = (table: string, rows: Record<string, unknown>[], id = externalDbId) =>
    connection.collection(registry.getCollectionName(table, id)).insertMany(rows);
  const year = new Date().getUTCFullYear();
  const doc = (salesRepId: string | null, subtotal: number, reportYear = year) => ({
    SalesRepId: salesRepId, Subtotal: subtotal, TotalAmount: subtotal, SalesTaxTotal: 0,
    CurrencyName: 'CRC', TxnDate: new Date(`${reportYear}-01-10T00:00:00Z`),
  });
  await seed('Invoice', [doc('rep-a', 100), doc('rep-b', 900), doc(null, 500),
    doc('rep-a', 20, year - 1), doc('rep-b', 80, year - 2)]);
  await seed('Invoice', [doc('rep-a', 9000)], String(other._id));
  await seed('SalesReceipt', [doc('rep-a', 30), doc('rep-b', 300)]);
  await seed('CreditMemo', [doc('rep-a', 10), doc('rep-b', 100)]);

  assert.deepEqual(
    new Set((await companyService.getExternalDbSourcesForCompany(companyId, memberId)).map(source => source.id)),
    new Set([externalDbId, String(other._id)])
  );
  const filters = { startDate: `01-01-${year}`, endDate: `31-01-${year}` };
  const denied = (error: { status?: number }) => error.status === 403;
  assert.ok((await getAvailableReports(externalDbId, memberId)).reports.some(report => report.key === 'sales'));
  await ExternalDb.updateOne({ _id: other._id }, { $push: { tables: { name: 'ReceivePayment' } } });
  assert.equal((await getAvailableReports(externalDbId, memberId)).reports.some(
    report => report.key === 'billing-payments-by-customer'
  ), false);
  await ExternalDb.updateOne({ _id: assigned._id }, { $push: { tables: { name: 'ReceivePayment' } } });
  const { default: VirtualParamModel } = await import('../models/virtualParamModel.js');
  await VirtualParamModel.create({
    externalDbId, tableName: 'SalesReceipt', name: 'salesReceiptBilling',
    parameterType: 'numeric_continuous', populationMethod: 'logical_rule',
    expression: 'TotalAmount * 2',
  });
  context.after(() => VirtualParamModel.deleteMany({ externalDbId }));
  const billingReport = (await getAvailableReports(externalDbId, memberId)).reports.find(
    report => report.key === 'billing-payments-by-customer'
  );
  assert.ok(billingReport);
  assert.match(billingReport.columns?.find(column => column.key === 'totalBilling')?.description ?? '',
    /Σ\(\{TotalAmount\} \* 2\)/);
  await VirtualParamModel.deleteMany({ externalDbId });
  const invoices = await executeReport('invoices', externalDbId, memberId, filters);
  assert.equal(invoices.data[0]?.subtotal, 1500);
  const result = await executeReport('sales', String(other._id), memberId, filters);
  assert.deepEqual(result.data.map(row => row.netSales).sort((a, b) => Number(a) - Number(b)), [1720, 9000]);
  assert.deepEqual((await getReportComparisonOptions('sales', externalDbId, memberId, filters)).availableYears, [year - 1, year - 2]);
  await assert.rejects(executeReport('sales', String(unrelated._id), memberId, filters), denied);
  await authorization.requireCompanyPermission(memberId, companyId, 'data_viewer', 'read');
  await authorization.requireCompanyPermission(memberId, companyId, 'report', 'export');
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

test('Admin receives the advanced activity permission without affecting source access', async t => {
  const companyId = String(company._id);
  const tenantConnection = getTenantConnection(
    company.dataDbName || defaultTenantDbName(companyId)
  );
  const AuthorizationPolicy = getCompanyAuthorizationPolicyModel(tenantConnection);
  const policy = await authorization.getActivePolicy(companyId);
  const logGrant = { roleKey: 'admin', resourceKey: 'log', actionKey: 'read_detail' };
  const selector = { _id: policy._id };
  t.after(async () => {
    await AuthorizationPolicy.updateOne(selector, { $set: { grants: policy.grants } });
  });
  await AuthorizationPolicy.updateOne(selector, { $push: { grants: logGrant } });

  const actorId = String(actor._id);
  const authorizeSourceRead = () => companyAuthorizationFacade.authorize({
    actorId,
    target: { kind: 'company', companyId },
    requirement: {
      kind: 'anyOf',
      permissions: [
        { resource: 'report', action: 'read' },
        { resource: 'data_viewer', action: 'read' },
      ],
    },
  });
  assert.deepEqual(await authorizeSourceRead(), { companyId });
  const effective = await authorization.getEffectivePermissions(actorId, companyId);
  assert.deepEqual(effective.permissions, [...policy.grants, logGrant]
    .filter(grant => grant.roleKey === 'admin')
    .map(grant => ({ resource: grant.resourceKey, action: grant.actionKey })));
  assert.ok(effective.permissions.some(permission =>
    permission.resource === 'log' && permission.action === 'read_advanced_activity'
  ));
  const unchanged = await authorization.getActivePolicy(companyId);
  assert.equal(unchanged.revision, policy.revision);
  assert.deepEqual(unchanged.grants.at(-1), logGrant);

  await AuthorizationPolicy.updateOne(selector, {
    $push: { grants: { roleKey: 'admin', resourceKey: 'data_source', actionKey: 'typo' } },
  });
  await assert.rejects(authorizeSourceRead, (error: { status?: number }) => error.status === 503);
});

test('company-scoped permissions are deny-by-default and matrix revisions take effect immediately', async () => {
  const policy = await authorization.getPolicyResponse(String(company._id));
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
  await authorization.updatePolicy(String(actor._id), String(company._id), policy.revision, analystCapabilities);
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

  const activePolicy = await authorization.getPolicyResponse(String(company._id));
  const withoutEmployeeExport = activePolicy.grants.filter(
    grant => !(grant.roleKey === 'employee' && grant.resourceKey === 'report' && grant.actionKey === 'export')
  );
  const changed = await authorization.updatePolicy(
    String(actor._id),
    String(company._id),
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
    authorization.updatePolicy(String(actor._id), String(company._id), activePolicy.revision, activePolicy.grants),
    (error: { status?: number }) => error.status === 409
  );
  const restored = await authorization.restorePolicyRevision(
    String(actor._id),
    String(company._id),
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
  const policyEvents = await companyLogEvents(String(company._id), {
    category: 'roles',
    actionCode: 'authorization.policy.updated',
  }, 3);
  assert.equal(policyEvents.length, 3);
});

test('permission reads do not upsert an existing policy or recheck company existence', async context => {
  const companyId = String(company._id);
  const tenantConnection = getTenantConnection(
    company.dataDbName || defaultTenantDbName(companyId)
  );
  const companyPolicy = getCompanyAuthorizationPolicyModel(tenantConnection);
  const policyUpsert = context.mock.method(companyPolicy, 'findOneAndUpdate', () => {
    throw new Error('an existing policy should not be upserted during permission reads');
  });
  const companyExists = context.mock.method(Company, 'exists', () => {
    throw new Error('the active-policy lookup already verifies company existence');
  });

  const permissions = await authorization.getEffectivePermissions(String(client._id), companyId);

  assert.ok(permissions.permissions.some(permission =>
    permission.resource === 'report' && permission.action === 'run'
  ));
  assert.equal(
    await authorization.hasCompanyPermission(
      String(client._id),
      companyId,
      'report',
      'run'
    ),
    true
  );
  assert.equal(policyUpsert.mock.callCount(), 0);
  assert.equal(companyExists.mock.callCount(), 0);
});

test('effective permissions reject an assignment for a deleted company', async () => {
  const missingCompanyId = new mongoose.Types.ObjectId();
  await AuthorizationAssignment.create({ userId: client._id, companyId: missingCompanyId, roleKey: 'client' });
  try {
    await assert.rejects(
      authorization.getEffectivePermissions(String(client._id), String(missingCompanyId)),
      (error: { status?: number }) => error.status === 404
    );
  } finally {
    await AuthorizationAssignment.deleteOne({ userId: client._id, companyId: missingCompanyId });
  }
});

test('authorization policy changes remain isolated to the selected company', async () => {
  const [companyA, companyB] = await Company.create([
    { name: 'Policy isolation A' },
    { name: 'Policy isolation B' },
  ]);
  const companyAId = String(companyA._id);
  const companyBId = String(companyB._id);
  const [policyA, policyB] = await Promise.all([
    authorization.getPolicyResponse(companyAId),
    authorization.getPolicyResponse(companyBId),
  ]);
  const grantToRemove = policyA.grants.find(
    grant => grant.roleKey === 'analyst' && grant.resourceKey === 'report' && grant.actionKey === 'run'
  );
  assert.ok(grantToRemove);
  assert.ok(policyB.grants.some(grant =>
    grant.roleKey === grantToRemove.roleKey &&
    grant.resourceKey === grantToRemove.resourceKey &&
    grant.actionKey === grantToRemove.actionKey
  ));

  const updatedA = await authorization.updatePolicy(
    String(actor._id),
    companyAId,
    policyA.revision,
    policyA.grants.filter(grant => grant !== grantToRemove)
  );
  const [currentA, currentB] = await Promise.all([
    authorization.getPolicyResponse(companyAId),
    authorization.getPolicyResponse(companyBId),
  ]);

  assert.equal(currentA.revision, updatedA.revision);
  assert.ok(!currentA.grants.some(grant =>
    grant.roleKey === grantToRemove.roleKey &&
    grant.resourceKey === grantToRemove.resourceKey &&
    grant.actionKey === grantToRemove.actionKey
  ));
  assert.equal(currentB.revision, policyB.revision);
  assert.ok(currentB.grants.some(grant =>
    grant.roleKey === grantToRemove.roleKey &&
    grant.resourceKey === grantToRemove.resourceKey &&
    grant.actionKey === grantToRemove.actionKey
  ));
});

test('required-parameter settings allow tenant Admin or the dedicated platform owner capability only', async () => {
  const { authorizeCompanyAdminOrPlatformCapability } = await import(
    '../services/companyRequiredParameterService.js'
  );
  const companyId = String(company._id);
  const actorId = String(actor._id);
  const clientId = String(client._id);

  await authorizeCompanyAdminOrPlatformCapability(
    actorId,
    companyId,
    'company_required_parameters:manage'
  );
  assert.equal(
    await authorization.hasCompanyPermission(clientId, companyId, 'company_settings', 'update'),
    true
  );
  await assert.rejects(
    authorizeCompanyAdminOrPlatformCapability(
      clientId,
      companyId,
      'company_required_parameters:manage'
    ),
    (error: { status?: number }) => error.status === 403
  );

  const owner = await User.create({
    name: 'Required Parameter Owner',
    email: 'required-parameter-owner@example.com',
    passwordHash: 'test',
    provider: 'local',
    emailVerified: true,
    companyIds: [],
  });
  await PlatformAdmin.create({
    userId: owner._id,
    capabilities: ['company_required_parameters:manage'],
    createdBy: owner._id,
  });

  await authorizeCompanyAdminOrPlatformCapability(
    String(owner._id),
    companyId,
    'company_required_parameters:manage'
  );
  assert.equal(
    await authorization.hasCompanyPermission(
      String(owner._id),
      companyId,
      'data_viewer',
      'read'
    ),
    false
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
    (await assignmentEvents({
      targetUserId: removableUser._id,
      companyId: removableCompany._id,
      action: 'revoke',
    })).length
  );
  assert.ok(
    (await assignmentEvents({
      targetUserId: removableUser._id,
      companyId: secondRemovableCompany._id,
      action: 'revoke',
    })).length
  );
  for (const companyId of [removableCompany._id, secondRemovableCompany._id]) {
    const deletionEvents = await companyLogEvents(String(companyId), {
      category: 'users',
      actionCode: 'managed_user.deleted',
      'entity.id': String(removableUser._id),
    });
    assert.equal(deletionEvents.length, 1);
  }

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
  const createdUserEvents = await companyLogEvents(companyId, {
    category: 'users',
    actionCode: 'managed_user.created',
    'entity.id': String(created._id),
  });
  assert.equal(createdUserEvents.length, 1);
  assert.equal(createdUserEvents[0].actor.type === 'user' ? createdUserEvents[0].actor.id : undefined, actorId);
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

  const policy = await authorization.getPolicyResponse(companyId);
  const changed = await authorization.updatePolicy(actorId, companyId, policy.revision, [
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
    assert.ok((await assignmentEvents({
      actorId: client._id, targetUserId: created._id, companyId: company._id, action: 'change',
    })).length);
    assert.equal(await User.exists({ email: 'denied@example.com' }), null);
  } finally {
    await authorization.restorePolicyRevision(actorId, companyId, policy.revision, changed.revision);
  }
});

test('company invitations continue when DNS is unavailable and defer account creation until acceptance', async () => {
  const { issueCompanyUserInvitation, acceptAccountInvitation } = await import(
    '../services/emailVerificationService.js'
  );
  const { PendingCompanyInvitation } = await import('../models/pendingCompanyInvitationModel.js');
  const { setMailTransport } = await import('../utils/mailer.js');
  const messages: Array<{ to: string; text: string }> = [];
  setMailTransport(async message => {
    messages.push({ to: message.to, text: message.text });
  });

  const email = 'verified-company-user@example.com';
  const invitationInput = {
    actorId: String(actor._id),
    companyId: String(company._id),
    email,
    name: 'Verified Company User',
    roleKey: 'analyst',
  };
  const membershipCount = await AuthorizationAssignment.countDocuments({
    companyId: company._id,
  }).exec();
  try {
    const invitation = await issueCompanyUserInvitation(invitationInput, async () => 'unavailable');
    assert.equal(invitation.email, email);
    assert.equal(await User.exists({ email }), null);
    assert.ok(await PendingCompanyInvitation.exists({ email }));
    assert.equal(
      await AuthorizationAssignment.countDocuments({ companyId: company._id }).exec(),
      membershipCount
    );
    assert.equal(messages.length, 1);
    assert.equal(messages[0].to, email);
    const invitationEvents = await companyLogEvents(String(company._id), {
      category: 'users',
      actionCode: 'managed_user.invited',
    });
    assert.equal(invitationEvents.length, 1);
    assert.equal(invitationEvents[0].actor.type === 'user' ? invitationEvents[0].actor.id : undefined, String(actor._id));
    await assert.rejects(
      userService.createUnassignedUser(email, 'Verified Company User', 'Q7!river-Lamp-84'),
      (error: { status?: number; message?: string }) =>
        error.status === 409 && error.message?.includes('invitación pendiente')
    );

    await assert.rejects(
      issueCompanyUserInvitation(invitationInput, async () => 'available'),
      (error: { status?: number; message?: string }) =>
        error.status === 409 && error.message?.includes('invitación pendiente')
    );
    await assert.rejects(
      issueCompanyUserInvitation(
        { ...invitationInput, email: String(actor.email) },
        async () => { throw new Error('DNS check should not run for a registered account'); }
      ),
      (error: { status?: number; message?: string }) =>
        error.status === 409 && error.message?.includes('ya está registrado')
    );

    const token = messages[0].text.match(/#token=([A-Za-z0-9_-]{43})/)?.[1];
    assert.ok(token);
    await acceptAccountInvitation(token, 'Q7!river-Lamp-84');

    const created = await User.findOne({ email }).orFail();
    assert.equal(created.emailVerified, true);
    assert.ok(created.passwordHash);
    assert.ok(created.emailVerifiedAt instanceof Date);
    assert.equal(
      await AuthorizationAssignment.findOne({ userId: created._id, companyId: company._id })
        .then(assignment => assignment?.roleKey),
      'analyst'
    );
    assert.equal(await PendingCompanyInvitation.exists({ email }), null);
    const acceptedEvents = await companyLogEvents(String(company._id), {
      category: 'users',
      actionCode: 'managed_user.invitation.accepted',
      'entity.id': String(created._id),
    });
    assert.equal(acceptedEvents.length, 1);
    assert.equal(acceptedEvents[0].actor.type === 'user' ? acceptedEvents[0].actor.id : undefined, String(created._id));
    assert.equal((await companyLogEvents(String(company._id), {
      category: 'users',
      actionCode: 'managed_user.created',
      'entity.id': String(created._id),
    })).length, 1);
  } finally {
    setMailTransport(null);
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
  assert.equal((await assignmentEvents({ companyId, action: 'assign' }, 2)).length, 2);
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
    (await assignmentEvents({
      actorId: legacyAdmin._id,
      targetUserId: legacyAdmin._id,
      companyId: legacyCompany._id,
      action: 'assign',
      newRoleKey: 'admin',
    })).length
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

  const [change] = await assignmentEvents({
    targetUserId: client._id,
    companyId: company._id,
    action: 'change',
  });
  assert.equal(change?.changes[0]?.before, 'client');
  assert.equal(change?.changes[0]?.after, 'employee');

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
  const tenantConnection = getTenantConnection(
    company.dataDbName || defaultTenantDbName(String(company._id))
  );
  const companyPolicy = getCompanyAuthorizationPolicyModel(tenantConnection);
  context.mock.method(companyPolicy, 'findOne', () => ({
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

  const forbidden = (error: { status?: number }) => error.status === 403;
  const tenantAdminId = String(actor._id);
  const tenantOptions = await authorization.listUserMembershipOptions(tenantAdminId, tenantAdminId);
  assert.ok(!tenantOptions.some(option => option.canAdd));
  await assert.rejects(authorization.assignCompanyUsers(tenantAdminId, companyAId, [tenantAdminId], 'admin'), forbidden);

  const ownOptions = await authorization.listUserMembershipOptions(platformOwnerId, platformOwnerId);
  assert.ok(ownOptions.find(option => option.companyId === companyAId)?.canAdd);
  await authorization.assignCompanyUsers(platformOwnerId, companyAId, [platformOwnerId], 'analyst');
  assert.deepEqual(await authorization.getCompanyIdsForUser(platformOwnerId), [companyAId]);
  const ownMembership = (await authorization.listUserMembershipOptions(platformOwnerId, platformOwnerId))
    .find(option => option.companyId === companyAId);
  assert.deepEqual(
    ownMembership && [ownMembership.roleKey, ownMembership.canAdd, ownMembership.canUpdate, ownMembership.canRemove],
    ['analyst', false, false, false]
  );
  await assert.rejects(authorization.assignCompanyUsers(platformOwnerId, companyAId, [platformOwnerId], 'admin'),
    (error: { status?: number }) => error.status === 409
  );
  await assert.rejects(authorization.setCompanyAssignment(platformOwnerId, companyAId, platformOwnerId, 'admin'), forbidden);
  await assert.rejects(authorization.removeCompanyAssignment(platformOwnerId, companyAId, platformOwnerId), forbidden);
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

test('company creation, profile updates and deletion persist tenant audit events', async () => {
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
  const { models: createdCompanyLogModels } = await getCompanyLogModels(createdId);
  const createdEvent = (await companyLogEvents(createdId, {
    category: 'companies',
    actionCode: 'company.created',
    'entity.id': createdId,
  }))[0];
  assert.ok(createdEvent);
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

  const businessId = String(stored?.businesses[0]._id);
  const profile = {
    id: createdId,
    name: 'Profile Group',
    businesses: [{
      _id: businessId,
      name: business.name,
      companyType: 1,
      phone: business.phone,
      idNumber: business.idNumber,
      economicActivity: business.economicActivity,
      geo: business.geo,
    }],
  };
  assert.deepEqual(await companyService.getCompanyById(createdId), profile);

  const profileAfterUpdate = await companyService.updateCompanyProfile(createdId, {
    name: 'Updated Profile Group',
    business: { ...business, name: 'Updated Profile Business', companyType: 'fisica' },
  }, String(actor._id));
  assert.deepEqual(profileAfterUpdate, {
    ...profile,
    name: 'Updated Profile Group',
    businesses: [{ ...profile.businesses[0], name: 'Updated Profile Business', companyType: 0 }],
  });
  const updatedEvent = (await companyLogEvents(createdId, {
    category: 'companies',
    actionCode: 'company.updated',
    'entity.id': createdId,
  }))[0];
  assert.ok(updatedEvent);
  const updated = await Company.findById(createdId).lean();
  assert.equal(updated?.name, 'Updated Profile Group');
  assert.equal(updated?.businesses[0].name, 'Updated Profile Business');
  assert.equal(updated?.businesses[0].companyType, 0);

  assert.deepEqual(await companyService.getCompaniesByIds([createdId]), [{
    id: createdId,
    name: 'Updated Profile Group',
  }]);

  await companyService.deleteCompany(createdId, String(actor._id));
  const deletedEvent = (await companyLogEvents(createdId, {
    category: 'companies',
    actionCode: 'company.deleted',
    'entity.id': createdId,
  }, 1, createdCompanyLogModels))[0];
  assert.ok(deletedEvent);
});

test('company source listing preserves sync metadata and redacts connection values by permission', async () => {
  const { SyncRun } = await import('../models/syncRunModel.js');
  const listingCompany = await Company.create({ name: 'Source Listing Company' });
  const companyId = String(listingCompany._id);
  await AuthorizationAssignment.create([
    { userId: client._id, companyId, roleKey: 'client', actorId: actor._id },
    { userId: employee._id, companyId, roleKey: 'employee', actorId: actor._id },
  ]);
  const timestamp = new Date('2026-01-02T03:04:05.000Z');
  const endpointUrl = 'https://source.example.com/';
  const auth = { type: 'basic', credentials: { username: 'test-user' } };
  const source = await ExternalDb.create({
    companyId,
    name: 'Source Listing',
    endpointUrl,
    auth,
    createdAt: timestamp,
    syncMode: 1,
    tables: [{
      name: 'Customer',
      initiallySynced: true,
      lastSync: timestamp,
      importCheckpoints: { sample: timestamp },
      params: [{ name: 'Name', alias: 'Name', type: 'string', sourceRef: 'source-name' }],
    }],
  });
  await Company.updateOne({ _id: listingCompany._id }, { $push: { externalDbs: source._id } });
  const run = await SyncRun.create({
    externalDbId: source._id,
    companyId,
    trigger: 'manual',
    status: 'completed',
    startedAt: timestamp,
    lastUpdatedAt: timestamp,
    completedAt: timestamp,
    totalTables: 1,
    completedTableCount: 1,
    totalProcessedRows: 12,
  });

  const managed = await companyService.getExternalDbSourcesForCompany(companyId, String(client._id));
  const reduced = await companyService.getExternalDbSourcesForCompany(companyId, String(employee._id));
  assert.equal(managed.length, 1);
  const [item] = managed;
  assert.equal(item.id, String(source._id));
  assert.equal(item.companyId, companyId);
  assert.equal(item.createdAt, timestamp.toISOString());
  assert.equal(item.status, 'active');
  assert.equal(item.syncMode, 'manual');
  assert.equal(item.endpointUrl, endpointUrl);
  assert.deepEqual(item.auth, auth);
  assert.deepEqual(item.tables, [{
    name: 'Customer',
    initiallySynced: true,
    lastSync: timestamp.toISOString(),
    virtualParamIds: [],
    params: [{ name: 'Name', type: 'string', sourceRef: 'source-name', isKey: false }],
  }]);
  assert.equal(item.sync?.id, String(run._id));
  assert.equal(item.sync?.totalProcessedRows, 12);
  assert.deepEqual(reduced, [{ ...item, endpointUrl: '', auth: {} }]);
});

test('data source detail, editing and creation preserve JSON and company permissions', async () => {
  const { default: externalDbRoutes } = await import('../routes/externalDbRoutes.js');
  const { default: cookieParser } = await import('cookie-parser');
  const { signSession } = await import('../utils/sessionToken.js');
  const { SESSION_COOKIE_NAME } = await import('../utils/sessionUtils.js');
  const { AppError } = await import('../utils/appError.js');
  const { getExternalDbById } = await import('../services/externalDbService.js');
  const { SyncRun } = await import('../models/syncRunModel.js');
  const { default: SyncLockManager } = await import('../utils/syncLockManager.js');
  const { defaultTablesByExternalDb, TypeOfOriginEnum } = await import('@ikxvxn/databi-sharedtypes');
  const detailCompany = await Company.create({ name: 'Source Detail Company' });
  const companyId = String(detailCompany._id);
  const { models } = await getCompanyLogModels(companyId);
  await AuthorizationAssignment.create([
    { userId: client._id, companyId, roleKey: 'client', actorId: actor._id },
    { userId: employee._id, companyId, roleKey: 'employee', actorId: actor._id },
  ]);
  const timestamp = new Date('2026-01-02T03:04:05.000Z');
  const endpointUrl = 'https://detail.example.com/';
  const auth = { type: 'basic', credentials: { username: 'test-user' } };
  const source = await ExternalDb.create({
    companyId,
    name: 'Source Detail',
    endpointUrl,
    auth,
    createdAt: timestamp,
    status: 0,
    syncMode: 2,
    automaticSyncMode: 0,
    tables: [{
      name: 'Customer',
      lastSync: timestamp,
      importCheckpoints: { sample: timestamp },
      params: [{ name: 'Name', alias: 'Name', type: 'string' }],
    }, { name: 'Uninitialized' }],
  });
  const id = String(source._id);
  const expected = {
    id,
    companyId,
    name: 'Source Detail',
    typeOfOrigin: 'quickbooks_desktop',
    endpointUrl,
    auth,
    createdAt: timestamp.toISOString(),
    status: 'inactive',
    syncMode: 'automatic',
    automaticSyncMode: 'daily',
    tables: [{
      name: 'Customer',
      lastSync: timestamp.toISOString(),
      initiallySynced: false,
      virtualParamIds: [],
      params: [{ name: 'Name', type: 'string', isKey: false }],
    }, {
      name: 'Uninitialized',
      initiallySynced: false,
      virtualParamIds: [],
      params: [],
    }],
  };
  assert.deepEqual(await getExternalDbById(id), expected, 'service returns plain JSON data');

  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/external-dbs', externalDbRoutes);
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(error instanceof AppError ? error.status : 500).json({ error: 'request failed' });
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const requestSource = (
      user?: typeof client,
      sourceId = id,
      request?: { method: 'PUT' | 'POST'; body: object }
    ) => {
      const cookie = user ? `${SESSION_COOKIE_NAME}=${signSession({
        user: { id: String(user._id), name: user.name, email: user.email, companyIds: [], provider: 'local' },
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
        provider: 'local',
      })}` : undefined;
      const path = sourceId ? `/external-dbs/${sourceId}` : '/external-dbs';
      return fetch(`http://127.0.0.1:${address.port}${path}`, {
        ...(request && { method: request.method, body: JSON.stringify(request.body) }),
        headers: {
          ...(cookie && { Cookie: cookie }),
          ...(request && { 'Content-Type': 'application/json' }),
        },
      });
    };

    const response = await requestSource(client);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), expected);
    assert.equal((await requestSource(employee)).status, 403, 'membership without data_source:read');
    assert.equal((await requestSource(actor)).status, 403, 'platform access without membership');
    assert.equal((await requestSource()).status, 401);
    assert.equal((await requestSource(client, String(new mongoose.Types.ObjectId()))).status, 404);

    const update = { name: 'Updated Source Detail' };
    const updateRequest = { method: 'PUT' as const, body: update };
    assert.equal((await requestSource(employee, id, updateRequest)).status, 403);
    assert.equal((await requestSource(undefined, id, updateRequest)).status, 401);
    assert.equal((await ExternalDb.findById(id).lean())?.name, expected.name);

    const updated = await requestSource(client, id, updateRequest);
    assert.equal(updated.status, 200);
    assert.deepEqual(await updated.json(), { ...expected, ...update });
    assert.equal((await ExternalDb.findById(id).lean())?.name, update.name);
    const activityFilter = { actionCode: 'data_source.configuration.updated', 'entity.id': id };
    const activity = await companyLogEvents(companyId, activityFilter);
    assert.equal(activity.length, 1);
    assert.equal(activity[0].actor.type === 'user' ? activity[0].actor.id : undefined, String(client._id));
    assert.deepEqual(activity[0].fields, ['name']);
    assert.deepEqual(activity[0].changes.map(({ field, before, after }) => [field, decryptLogName(String(before)), decryptLogName(String(after))]), [['name', expected.name, update.name]]);
    assert.equal(
      await models.LogEvent.countDocuments({ actionCode: 'data_source.read', 'entity.id': id }),
      0,
      'opening a data source detail is not an audited resource mutation or individual data read'
    );

    const createBody = { companyId, name: 'Simple Source', endpointUrl, auth, syncMode: 1 };
    const created = await requestSource(client, '', { method: 'POST', body: createBody });
    assert.equal(created.status, 201);
    const createdSource = await created.json();
    const { id: simpleId, createdAt: simpleCreatedAt, ...simpleFields } = createdSource;
    assert.match(simpleId, /^[0-9a-f]{24}$/);
    assert.equal(new Date(simpleCreatedAt).toISOString(), simpleCreatedAt);
    assert.deepEqual(simpleFields, {
      ...createBody,
      typeOfOrigin: 'quickbooks_desktop',
      status: 'active',
      syncMode: 'manual',
      tables: [],
    });

    const fullBody = {
      ...createBody,
      name: 'Full Source',
      tables: [{
        name: 'SourceRows',
        params: [{ name: 'RowId', alias: 'RowId', type: 'string', isKey: true }],
      }],
    };
    const fullRequest = { method: 'POST' as const, body: fullBody };
    assert.equal((await requestSource(employee, 'full', fullRequest)).status, 403);
    assert.equal(await ExternalDb.exists({ companyId, name: fullBody.name }), null);

    // Keep virtual parameter provisioning out of this HTTP contract test.
    const origin = TypeOfOriginEnum.quickbooks_desktop;
    const defaults = defaultTablesByExternalDb[origin];
    defaultTablesByExternalDb[origin] = defaults.map(table => ({ ...table, defaultParams: [] }));
    let full: Awaited<ReturnType<typeof requestSource>>;
    try {
      full = await requestSource(client, 'full', fullRequest);
    } finally {
      defaultTablesByExternalDb[origin] = defaults;
    }
    assert.equal(full.status, 201);
    const { id: fullId, createdAt: fullCreatedAt, sync, syncRunId, ...fullFields } = await full.json();
    assert.match(fullId, /^[0-9a-f]{24}$/);
    assert.equal(new Date(fullCreatedAt).toISOString(), fullCreatedAt);
    assert.deepEqual(fullFields, {
      ...simpleFields,
      name: fullBody.name,
      status: 'syncing',
      tables: [{
        name: 'SourceRows',
        initiallySynced: false,
        virtualParamIds: [],
        params: [{ name: 'RowId', type: 'string', isKey: true }],
      }],
    });
    assert.equal(sync.id, syncRunId);
    assert.equal(sync.trigger, 'initial');
    assert.equal(sync.totalTables, 1);
    assert.ok(await Company.exists({ _id: companyId, externalDbs: fullId }));
    assert.ok(await SyncRun.exists({
      _id: syncRunId, externalDbId: fullId, companyId, requestedBy: client._id,
    }));

    // The test company has no tenant DB, so background sync stops before reaching the provider.
    const lockManager = SyncLockManager.getInstance();
    for (let attempt = 0; attempt < 100 && lockManager.isLocked(fullId); attempt++) {
      await delay(20);
    }
    assert.equal(lockManager.isLocked(fullId), false);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
  }
});

test('company profile preserves projected legacy businesses with incomplete fields', async () => {
  const legacyCompany = await Company.create({
    name: 'Legacy Profile Group',
    businesses: [{ name: 'Legacy Business', phone: null, geo: { provinceId: 1 } }],
  });
  const id = String(legacyCompany._id);
  const partialProfile = await companyService.getCompanyById(id);
  assert.deepEqual(partialProfile, {
    id,
    name: 'Legacy Profile Group',
    businesses: [{
      _id: String(legacyCompany.businesses[0]._id),
      name: 'Legacy Business',
      phone: null,
      geo: { provinceId: 1 },
    }],
  });
});

test('company profile routes return the projected JSON and enforce company permissions', async () => {
  const { default: companyRoutes } = await import('../routes/companyRoutes.js');
  const { AppError } = await import('../utils/appError.js');
  const tableId = new mongoose.Types.ObjectId();
  const roleId = new mongoose.Types.ObjectId();
  const recipeId = new mongoose.Types.ObjectId();
  const createdAt = new Date('2026-01-02T03:04:05.000Z');
  const profileCompany = await Company.create({
    name: 'HTTP Profile Group',
    dataDbName: 'http_profile_private',
    businesses: [{
      name: 'Legacy Business',
      phone: null,
      geo: { provinceId: 1 },
      roles: [{ _id: roleId, name: 'Legacy role', permissions: [{ name: 'read_reports' }] }],
      accessibleTables: [tableId],
      recipes: [{ _id: recipeId, name: 'Legacy recipe', queryTemplate: { filter: 'active' } }],
      createdAt,
    }],
  });
  const companyId = String(profileCompany._id);
  const businessId = String(profileCompany.businesses[0]._id);
  await AuthorizationAssignment.create([
    { userId: client._id, companyId, roleKey: 'client', actorId: actor._id },
    { userId: employee._id, companyId, roleKey: 'employee', actorId: actor._id },
  ]);
  const originalProfile = {
    id: companyId,
    name: 'HTTP Profile Group',
    businesses: [{
      _id: businessId,
      name: 'Legacy Business',
      phone: null,
      geo: { provinceId: 1 },
    }],
  };
  const update = {
    name: 'Updated HTTP Profile Group',
    business: {
      name: 'Updated Business',
      companyType: 'juridica',
      phone: '22223333',
      idNumber: '31011234',
      economicActivity: 'Comercio',
      geo: { provinceId: 1, cantonId: 101, districtId: 10101 },
    },
  };
  let sessionUser: typeof employee | null = employee;
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    if (sessionUser) {
      req.authSession = {
        user: {
          id: String(sessionUser._id),
          email: sessionUser.email,
          name: sessionUser.name,
          companyIds: [],
          provider: 'local',
        },
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
        provider: 'local',
      };
    }
    next();
  });
  app.use('/companies', companyRoutes);
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(error instanceof AppError ? error.status : 500).json({ error: 'request failed' });
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const companyUrl = `http://127.0.0.1:${address.port}/companies/${companyId}`;
    const businessUrl = `${companyUrl}/businesses`;
    const putProfile = () => fetch(`${companyUrl}/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(update),
    });

    const employeeRead = await fetch(companyUrl);
    assert.equal(employeeRead.status, 200);
    assert.deepEqual(await employeeRead.json(), originalProfile);
    const expectedBusinesses = [{
      ...originalProfile.businesses[0],
      roles: [{ _id: String(roleId), name: 'Legacy role', permissions: [{ name: 'read_reports' }] }],
      accessibleTables: [String(tableId)],
      recipes: [{ _id: String(recipeId), name: 'Legacy recipe', queryTemplate: { filter: 'active' } }],
      createdAt: createdAt.toISOString(),
    }];
    assert.deepEqual(await companyService.getBusinessesByCompanyId(companyId), expectedBusinesses);
    const businessList = await fetch(businessUrl);
    assert.equal(businessList.status, 200);
    assert.deepEqual(await businessList.json(), expectedBusinesses);
    assert.equal((await putProfile()).status, 403, 'employee cannot edit the profile');

    sessionUser = actor;
    assert.equal((await fetch(companyUrl)).status, 403, 'platform access does not grant membership');
    assert.equal((await fetch(businessUrl)).status, 403);
    assert.equal((await putProfile()).status, 403, 'non-members cannot edit the profile');

    sessionUser = null;
    assert.equal((await fetch(companyUrl)).status, 401);
    assert.equal((await fetch(businessUrl)).status, 401);
    assert.equal((await putProfile()).status, 401);

    sessionUser = client;
    const beforeUpdate = await fetch(companyUrl);
    assert.equal(beforeUpdate.status, 200);
    assert.deepEqual(await beforeUpdate.json(), originalProfile, 'denied writes leave the profile unchanged');

    const updated = await putProfile();
    assert.equal(updated.status, 200);
    const expectedUpdate = {
      id: companyId,
      name: update.name,
      businesses: [{ ...update.business, _id: businessId, companyType: 1 }],
    };
    assert.deepEqual(await updated.json(), expectedUpdate);

    const readAfterUpdate = await fetch(companyUrl);
    assert.equal(readAfterUpdate.status, 200);
    assert.deepEqual(await readAfterUpdate.json(), expectedUpdate);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
  }
});

test('new company policies use defaults without reading or importing the legacy central policy', async () => {
  const legacyRevision = 42;
  const legacyGrants = [
    { roleKey: 'admin', resourceKey: 'log', actionKey: 'read_access' },
    { roleKey: 'admin', resourceKey: 'report', actionKey: 'delete' },
  ];
  const createdAt = new Date();
  const legacyPolicyCollection = mongoose.connection.collection('authorizationpolicies');
  await legacyPolicyCollection.updateOne(
    { _id: 'active' },
    {
      $set: {
        revision: legacyRevision,
        grants: legacyGrants,
        history: [{ revision: legacyRevision, grants: legacyGrants, actorId: 'legacy', createdAt }],
        updatedAt: createdAt,
        updatedBy: 'legacy',
      },
    },
    { upsert: true }
  );

  const newCompany = await Company.create({ name: 'No policy data migration' });
  const companyId = String(newCompany._id);
  const policy = await authorization.getPolicyResponse(companyId);
  const centralPolicy = await legacyPolicyCollection.findOne({ _id: 'active' });

  assert.equal(policy.companyId, companyId);
  assert.equal(policy.revision, 1);
  assert.equal(policy.history.length, 1);
  assert.equal(policy.history[0]?.actorId, 'system');
  assert.ok(policy.grants.some(grant =>
    grant.roleKey === 'admin' && grant.resourceKey === 'company_settings' && grant.actionKey === 'read'
  ));
  assert.ok(!policy.grants.some(grant => grant.actionKey === 'read_access'));
  assert.ok(!policy.grants.some(grant =>
    grant.roleKey === 'admin' && grant.resourceKey === 'report' && grant.actionKey === 'delete'
  ));
  assert.equal(centralPolicy?.revision, legacyRevision);
  assert.deepEqual(centralPolicy?.grants, legacyGrants);
});
