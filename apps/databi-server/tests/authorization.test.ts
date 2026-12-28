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
  AuthorizationAssignmentAudit,
  AuthorizationPolicy,
  AuthorizationRole,
} = await import('../models/authorizationModels.js');
const { Organization } = await import('../models/organizationModel.js');
const { PendingCompanyInvitation } = await import('../models/pendingCompanyInvitationModel.js');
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

const rootOrgHolder: { id?: mongoose.Types.ObjectId } = {};

before(async () => {
  const rootOrg = await Organization.create({ name: 'Root Org', ownerUserId: actor._id });
  rootOrgHolder.id = rootOrg._id as mongoose.Types.ObjectId;
  await Company.updateOne({ _id: company._id }, { $set: { organizationId: rootOrg._id } }).exec();
  company.organizationId = rootOrg._id as mongoose.Types.ObjectId;
  await User.updateMany(
    { _id: { $in: [actor._id, client._id, employee._id] } },
    { $set: { organizationId: rootOrg._id } }
  ).exec();
  await authorization.getPolicyResponse(String(company._id));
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
  assert.ok(!(await authorization.getPolicyResponse(companyId)).roles.some(item => item.key === role.key));
  assert.ok(!(await authorization.getPolicyResponse(otherId)).roles.some(item => item.key === role.key));
  await authorization.setCompanyAssignment(adminId, companyId, memberId, role.key);
  const memberAssignment = (await authorization.listCompanyAssignments(companyId)).find(
    item => item.userId === memberId
  );
  assert.equal(memberAssignment?.roleName, 'Consulta de ventas');
  assert.deepEqual((await authorization.getEffectivePermissions(memberId, companyId)).permissions, [
    { resource: 'report', action: 'read' },
  ]);
  await assert.rejects(authorization.setCompanyAssignment(adminId, otherId, memberId, role.key));
  await assert.rejects(authorization.createCompanyRole(memberId, companyId, 'Otro', allowed));
  await assert.rejects(authorization.createCompanyRole(adminId, companyId, 'No delegable', [
    { resourceKey: 'organization', actionKey: 'manage_other_companies' },
  ]));
  const updatedPermissions = [{ resourceKey: 'report', actionKey: 'run' }];
  const denied = (error: { status?: number }) => error.status === 403;
  const notFound = (error: { status?: number }) => error.status === 404;
  await assert.rejects(authorization.updateCompanyRole(memberId, companyId, role.key, 'No', updatedPermissions), denied);
  await assert.rejects(authorization.updateCompanyRole(adminId, otherId, role.key, 'No', updatedPermissions), notFound);
  await assert.rejects(authorization.deleteCompanyRole(adminId, otherId, 'analyst'),
    (error: { status?: number }) => error.status === 409
  );
  await assert.rejects(authorization.deleteCompanyRole(adminId, companyId, 'admin'), denied);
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

test('Admin receives fixed grants including advanced activity and invalid non-admin grant fails closed', async t => {
  const companyId = String(company._id);
  const policy = await authorization.getActivePolicy(companyId);
  const selector = { _id: policy._id };
  t.after(async () => {
    await AuthorizationPolicy.updateOne(selector, { $set: { grants: policy.grants } });
  });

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
  assert.equal(effective.roleKey, 'admin');
  assert.ok(effective.permissions.some(permission =>
    permission.resource === 'log' && permission.action === 'read_advanced_activity'
  ));
  assert.ok(effective.permissions.some(permission =>
    permission.resource === 'log' && permission.action === 'read_detail'
  ));
  assert.ok(effective.permissions.some(permission =>
    permission.resource === 'organization' && permission.action === 'manage_roles'
  ));
  // actor is ownerUserId of rootOrg so owner implicitly holds organization:manage_other_companies
  assert.equal(
    effective.permissions.some(permission =>
      permission.resource === 'organization' && permission.action === 'manage_other_companies'
    ),
    true
  );
  const unchanged = await authorization.getActivePolicy(companyId);
  assert.equal(unchanged.revision, policy.revision);

  await AuthorizationPolicy.updateOne(selector, {
    $push: { grants: { roleKey: 'client', resourceKey: 'data_source', actionKey: 'typo' } },
  });
  await assert.rejects(
    companyAuthorizationFacade.authorize({
      actorId: String(client._id),
      target: { kind: 'company', companyId },
      requirement: { kind: 'one', permission: { resource: 'report', action: 'read' } },
    }),
    (error: { status?: number }) => error.status === 503
  );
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
  const policyUpsert = context.mock.method(AuthorizationPolicy, 'findOneAndUpdate', () => {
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
  const { Organization } = await import('../models/organizationModel.js');
  const [orgA, orgB] = await Organization.create([
    { name: 'Policy isolation Org A', ownerUserId: actor._id },
    { name: 'Policy isolation Org B', ownerUserId: actor._id },
  ]);
  const [companyA, companyB] = await Company.create([
    { name: 'Policy isolation A', organizationId: orgA._id },
    { name: 'Policy isolation B', organizationId: orgB._id },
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

test('required-parameter settings allow holders of company_settings:manage only', async () => {
  const { authorizeCompanyRequiredParameters } = await import(
    '../services/companyRequiredParameterService.js'
  );
  const companyId = String(company._id);
  const actorId = String(actor._id);
  const clientId = String(client._id);

  await authorizeCompanyRequiredParameters(actorId, companyId);
  assert.equal(
    await authorization.hasCompanyPermission(clientId, companyId, 'company_settings', 'update'),
    true
  );
  await assert.rejects(
    authorizeCompanyRequiredParameters(clientId, companyId),
    (error: { status?: number }) => error.status === 403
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

  const pendingUser = await User.create({
    name: 'Pending Status User',
    email: 'pending-status@example.com',
    passwordHash: null,
    provider: 'local',
    emailVerified: false,
    companyIds: [],
  });
  const pendingPage = await userService.listManagedUsers('pending-status@example.com', 1, 10, 'pending');
  assert.equal(pendingPage.data.length, 1);
  assert.equal(String(pendingPage.data[0]._id), String(pendingUser._id));
  const verifiedMismatch = await userService.listManagedUsers('pending-status@example.com', 1, 10, 'verified');
  assert.equal(verifiedMismatch.data.length, 0);
  await User.deleteOne({ _id: pendingUser._id });
});

test('managed user deletion is authorized and protects the last company admin', async () => {
  const removableCompany = await Company.create({ name: 'Removable User Company', organizationId: rootOrgHolder.id });
  const secondRemovableCompany = await Company.create({ name: 'Second Removable User Company', organizationId: rootOrgHolder.id });
  const removableUser = await User.create({
    name: 'Removable User',
    email: 'removable-user@example.com',
    passwordHash: 'test',
    provider: 'local',
    emailVerified: true,
    organizationId: rootOrgHolder.id,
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

  const protectedCompany = await Company.create({ name: 'Protected User Company', organizationId: rootOrgHolder.id });
  const protectedUser = await User.create({
    name: 'Protected User',
    email: 'protected-user@example.com',
    passwordHash: 'test',
    provider: 'local',
    emailVerified: true,
    organizationId: rootOrgHolder.id,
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
    // Pure permission-driven RBAC: actor holding create/assign/update/delete can manage any role, incl. admin.
    await assert.rejects(
      authorization.createCompanyUser(String(employee._id), companyId, 'denied@example.com', 'Denied', 'analyst'),
      isForbidden
    );
    const employeeUpdate = await authorization.setCompanyAssignment(clientId, companyId, createdId, 'employee');
    assert.equal(employeeUpdate.roleKey, 'employee');
    const adminPromo = await authorization.setCompanyAssignment(clientId, companyId, createdId, 'admin');
    assert.equal(adminPromo.roleKey, 'admin');
    const analystUpdate = await authorization.setCompanyAssignment(clientId, companyId, createdId, 'analyst');
    assert.equal(analystUpdate.roleKey, 'analyst');
    const outsider = await User.findOne({ email: 'managed-user@example.com' }).orFail();
    await assert.rejects(
      authorization.setCompanyAssignment(clientId, companyId, String(outsider._id), 'employee'),
      (error: { status?: number }) => error.status === 404
    );
    await assert.rejects(
      authorization.setCompanyAssignment(clientId, String(new mongoose.Types.ObjectId()), createdId, 'client'),
      (error: { status?: number }) => error.status === 404 || error.status === 403
    );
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
    { name: 'Membership Available', organizationId: rootOrgHolder.id },
    { name: 'Membership Read Only', organizationId: rootOrgHolder.id },
    { name: 'Membership Protected', organizationId: rootOrgHolder.id },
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
  // actor is ownerUserId of rootOrg so actor can manage sibling empresas in rootOrg, but cannot delete last admin
  assert.equal(byId.get(String(readOnly._id))?.canRemove, true);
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
  const targetCompany = await Company.create({ name: 'Batch Assignment Company', organizationId: rootOrgHolder.id });
  const companyId = String(targetCompany._id);
  const actorId = String(actor._id);
  await AuthorizationAssignment.create({ userId: actor._id, companyId, roleKey: 'admin', actorId });
  const [first, second, third] = await User.create(
    ['a', 'b', 'c'].map(key => ({
      name: `Batch Candidate ${key}`, email: `batch-${key}@example.com`,
      passwordHash: 'test', provider: 'local', emailVerified: true,
      organizationId: rootOrgHolder.id, companyIds: [],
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

test('initial Admin assignment links the account and is audited', async () => {
  const legacyCompany = await Company.create({ name: 'Legacy Company' });
  const legacyAdmin = await User.create({
    name: 'Initial Admin',
    email: 'legacy-admin@example.com',
    passwordHash: 'test',
    provider: 'local',
    emailVerified: true,
    companyIds: [legacyCompany._id],
  });
  await authorization.ensureCompanyOrganization(String(legacyCompany._id));
  const assignment = await authorization.assignInitialCompanyAdmin(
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
    (error: { status?: number }) => error.status === 403
  );
  // Q2: Admin CAN promote another member to Admin
  const promoted = await authorization.setCompanyAssignment(
    String(actor._id),
    String(company._id),
    String(employee._id),
    'admin'
  );
  assert.equal(promoted.roleKey, 'admin');
  await authorization.setCompanyAssignment(
    String(actor._id),
    String(company._id),
    String(employee._id),
    'employee'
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
  context.mock.method(AuthorizationPolicy, 'findOne', () => ({
    session: () => ({ lean: () => ({ exec: async () => { throw policyError; } }) }),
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

test('organization owner and delegated manage_other_companies manage sibling empresas cleanly', async () => {
  const orgOwner = await User.create({
    name: 'Org Owner Membership',
    email: 'org-owner-membership@example.com',
    passwordHash: 'test',
    provider: 'local',
    emailVerified: true,
    companyIds: [],
  });
  const org = await Organization.create({ name: 'Org Membership', ownerUserId: orgOwner._id });
  await authorization.seedOrganizationRoles(org._id as mongoose.Types.ObjectId);
  const [companyA, companyB] = await Company.create([
    { name: 'Org Membership Company A', organizationId: org._id },
    { name: 'Org Membership Company B', organizationId: org._id },
  ]);
  const targetUser = await User.create({
    name: 'Cross-company Member',
    email: 'cross-company-member@example.com',
    passwordHash: 'test',
    provider: 'local',
    emailVerified: true,
    organizationId: org._id,
    companyIds: [],
  });
  const companyAdmin = await User.create({
    name: 'Single Company Admin',
    email: 'single-company-admin@example.com',
    passwordHash: 'test',
    provider: 'local',
    emailVerified: true,
    organizationId: org._id,
    companyIds: [],
  });
  await User.updateOne({ _id: orgOwner._id }, { $set: { organizationId: org._id } }).exec();
  await AuthorizationAssignment.create({
    userId: companyAdmin._id,
    companyId: companyA._id,
    roleKey: 'admin',
    actorId: orgOwner._id,
  });

  const orgOwnerId = String(orgOwner._id);
  const targetUserId = String(targetUser._id);
  const companyAdminId = String(companyAdmin._id);
  const companyAId = String(companyA._id);
  const companyBId = String(companyB._id);
  const ownerCapabilities = await authorization.getAccountCapabilities(orgOwnerId, companyAId);
  assert.deepEqual(ownerCapabilities, {
    isOrganizationOwner: true,
    canCreateCompany: true,
    canManageRoles: true,
    canManageUsers: true,
    canManageOtherCompanies: true,
  });

  const ownerOptions = await authorization.listUserMembershipOptions(orgOwnerId, targetUserId, undefined, companyAId);
  const optionByCompany = new Map(ownerOptions.map(option => [option.companyId, option]));
  for (const cid of [companyAId, companyBId]) {
    const option = optionByCompany.get(cid);
    assert.ok(option?.canAdd);
    assert.ok(option.assignableRoles.some(role => role.key === 'admin'));
  }

  // Single-company Admin WITHOUT manage_other_companies CANNOT reach sibling Company B
  const adminOptions = await authorization.listUserMembershipOptions(companyAdminId, targetUserId, undefined, companyAId);
  assert.deepEqual(adminOptions.map(o => o.companyId), [companyAId]);
  assert.ok(adminOptions[0]?.assignableRoles.some(role => role.key === 'admin'));
  await assert.rejects(
    authorization.assignCompanyUsers(companyAdminId, companyBId, [targetUserId], 'employee'),
    (error: { status?: number }) => error.status === 403
  );

  // Admin CAN assign another Admin in their own company (Q2)
  await authorization.assignCompanyUsers(companyAdminId, companyAId, [targetUserId], 'admin');
  await authorization.assignCompanyUsers(orgOwnerId, companyBId, [targetUserId], 'employee');
  const [permissionsA, permissionsB] = await Promise.all([
    authorization.getEffectivePermissions(targetUserId, companyAId),
    authorization.getEffectivePermissions(targetUserId, companyBId),
  ]);
  assert.ok(permissionsA.permissions.some(p => p.resource === 'company_settings' && p.action === 'delete'));
  assert.ok(!permissionsB.permissions.some(p => p.resource === 'company_settings' && p.action === 'delete'));

  await authorization.setCompanyAssignment(orgOwnerId, companyBId, targetUserId, 'analyst');
  await authorization.removeCompanyAssignment(orgOwnerId, companyBId, targetUserId);
  await authorization.removeCompanyAssignment(orgOwnerId, companyAId, targetUserId);
  await assert.rejects(
    authorization.removeCompanyAssignment(orgOwnerId, companyAId, companyAdminId),
    (error: { status?: number }) => error.status === 409
  );
});

test('account overview reports one role per company and organization ownership flag', async () => {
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
  const overviewNonOwner = await authentication.getAccountOverview(String(accountUser._id));
  assert.equal(overviewNonOwner.isOrganizationOwner, false);
  await Organization.create({ name: 'Account Overview Org', ownerUserId: accountUser._id });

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
  assert.equal(overview.isOrganizationOwner, true);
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

test('Phase 5: Compañía owns roles across sibling empresas, deletes unused non-admin roles without resurrection, sorts deterministically, and isolates Miembros de la compañía', async context => {
  const { Organization } = await import('../models/organizationModel.js');
  const orgA = await Organization.create({ name: 'Compañía Alfa', ownerUserId: actor._id });
  const orgB = await Organization.create({ name: 'Compañía Beta', ownerUserId: actor._id });
  await authorization.seedOrganizationRoles(orgA._id as mongoose.Types.ObjectId);
  await authorization.seedOrganizationRoles(orgB._id as mongoose.Types.ObjectId);

  const [empA1, empA2, empB1] = await Company.create([
    { name: 'Alfa Retail', organizationId: orgA._id },
    { name: 'Alfa Logistics', organizationId: orgA._id },
    { name: 'Beta Corp', organizationId: orgB._id },
  ]);
  const empA1Id = String(empA1._id);
  const empA2Id = String(empA2._id);
  const empB1Id = String(empB1._id);

  const [zoe, ana, outsider] = await User.create([
    { name: 'Zoe Ruiz', email: 'zoe@alfa.test', passwordHash: 'test', provider: 'local', emailVerified: true, organizationId: orgA._id, companyIds: [] },
    { name: 'Ana Gómez', email: 'ana@alfa.test', passwordHash: 'test', provider: 'local', emailVerified: true, organizationId: orgA._id, companyIds: [] },
    { name: 'Carlos Externo', email: 'carlos@beta.test', passwordHash: 'test', provider: 'local', emailVerified: true, organizationId: orgB._id, companyIds: [] },
  ]);

  context.after(async () => {
    await companyService.deleteCompany(empA1Id, String(actor._id));
    await companyService.deleteCompany(empA2Id, String(actor._id));
    await companyService.deleteCompany(empB1Id, String(actor._id));
    await User.deleteMany({ _id: { $in: [zoe._id, ana._id, outsider._id] } });
    await Organization.deleteMany({ _id: { $in: [orgA._id, orgB._id] } });
  });

  await AuthorizationAssignment.create([
    { userId: actor._id, companyId: empA1._id, roleKey: 'admin', actorId: actor._id },
    { userId: actor._id, companyId: empA2._id, roleKey: 'admin', actorId: actor._id },
    { userId: actor._id, companyId: empB1._id, roleKey: 'admin', actorId: actor._id },
    { userId: zoe._id, companyId: empA1._id, roleKey: 'client', actorId: actor._id },
    { userId: ana._id, companyId: empA1._id, roleKey: 'analyst', actorId: actor._id },
    { userId: zoe._id, companyId: empA2._id, roleKey: 'employee', actorId: actor._id },
    { userId: outsider._id, companyId: empB1._id, roleKey: 'employee', actorId: actor._id },
  ]);

  // 1. "Administrador" name & role propagation across sibling empresas in the same Compañía
  const rolesA1 = await authorization.listCompanyRoles(empA1Id);
  assert.equal(rolesA1.find(r => r.key === 'admin')?.name, 'Administrador');
  const sharedRole = await authorization.createCompanyRole(
    String(actor._id),
    empA1Id,
    'Supervisor Compañía',
    [{ resourceKey: 'report', actionKey: 'read' }]
  );
  const rolesA2 = await authorization.listCompanyRoles(empA2Id);
  const rolesB1 = await authorization.listCompanyRoles(empB1Id);
  assert.ok(rolesA2.some(r => r.key === sharedRole.key && r.name === 'Supervisor Compañía'));
  assert.ok(!rolesB1.some(r => r.key === sharedRole.key), 'Sibling Compañía Beta stays isolated');

  // 2. Deterministic sorting survives inline role changes (Ana before Zoe even if Zoe has roleKey 'client')
  const beforeSort = await authorization.listCompanyAssignments(empA1Id);
  assert.deepEqual(
    beforeSort.map(a => a.name),
    ['Ana Gómez', 'Databi Admin', 'Zoe Ruiz']
  );
  await authorization.setCompanyAssignment(String(actor._id), empA1Id, String(zoe._id), 'analyst');
  const afterSort = await authorization.listCompanyAssignments(empA1Id);
  assert.deepEqual(
    afterSort.map(a => a.name),
    ['Ana Gómez', 'Databi Admin', 'Zoe Ruiz'],
    'Inline role change never shifts row order'
  );

  // 3. Only "Administrador" cannot be deleted; deleting unused non-admin roles checks all empresas of Compañía and never resurrects
  await assert.rejects(
    authorization.deleteCompanyRole(String(actor._id), empA1Id, 'admin'),
    (error: { status?: number }) => error.status === 403
  );
  await assert.rejects(
    authorization.deleteCompanyRole(String(actor._id), empA1Id, 'employee'),
    (error: { status?: number }) => error.status === 409,
    'Blocked when assigned in sibling empresa empA2'
  );
  await authorization.setCompanyAssignment(String(actor._id), empA2Id, String(zoe._id), 'analyst');
  await authorization.deleteCompanyRole(String(actor._id), empA1Id, 'employee');
  await authorization.seedOrganizationRoles(orgA._id as mongoose.Types.ObjectId);
  assert.ok(!(await authorization.listCompanyRoles(empA1Id)).some(r => r.key === 'employee'));
  assert.ok(!(await authorization.listCompanyRoles(empA2Id)).some(r => r.key === 'employee'));
  assert.ok((await authorization.listCompanyRoles(empB1Id)).some(r => r.key === 'employee'));

  // 4. Strictly Compañía-scoped Miembros de la compañía & ManageUserCompaniesModal
  const scopeA = await authorization.resolveManagedUsersScope(String(actor._id), empA1Id);
  const orgUsers = await userService.listManagedUsers(undefined, 1, 20, undefined, scopeA);
  const emails = orgUsers.data.map(u => u.email);
  assert.ok(emails.includes('ana@alfa.test'));
  assert.ok(emails.includes('zoe@alfa.test'));
  assert.ok(!emails.includes('carlos@beta.test'), 'External Compañía Beta user never leaks into Alfa');

  const membershipsMap = await authorization.listManagedUserMemberships([String(zoe._id)], scopeA.companyIds);
  const zoeCompanyNames = (membershipsMap.get(String(zoe._id)) ?? []).map(m => m.companyName);
  assert.deepEqual(zoeCompanyNames, ['Alfa Logistics', 'Alfa Retail']);

  const zoeOptions = await authorization.listUserMembershipOptions(
    String(actor._id),
    String(zoe._id),
    undefined,
    empA1Id
  );
  assert.deepEqual(zoeOptions.map(o => o.companyName), ['Alfa Logistics', 'Alfa Retail']);
});

test('Phase 6: Compañía Administrador fuses PlatformAdmin within organizationId and enforces assignment/privacy/deletion isolation', async context => {
  const { Organization } = await import('../models/organizationModel.js');
  const [adminUser, memberUser, outsiderUser, empresarioUser] = await User.create([
    { name: 'Org Admin Six', email: 'org-admin-6@alfa.test', passwordHash: 'test', provider: 'local', emailVerified: true, companyIds: [] },
    { name: 'Org Member Six', email: 'org-member-6@alfa.test', passwordHash: 'test', provider: 'local', emailVerified: false, companyIds: [] },
    { name: 'Foreign User Six', email: 'foreign-6@beta.test', passwordHash: 'test', provider: 'local', emailVerified: true, companyIds: [] },
    { name: 'Empresario Six', email: 'empresario-6@alfa.test', passwordHash: 'test', provider: 'local', emailVerified: true, companyIds: [] },
  ]);
  const orgA = await Organization.create({ name: 'Org Phase 6 A', ownerUserId: adminUser._id });
  const orgB = await Organization.create({ name: 'Org Phase 6 B', ownerUserId: outsiderUser._id });
  await authorization.seedOrganizationRoles(orgA._id as mongoose.Types.ObjectId);
  await authorization.seedOrganizationRoles(orgB._id as mongoose.Types.ObjectId);
  await User.updateMany(
    { _id: { $in: [adminUser._id, memberUser._id, empresarioUser._id] } },
    { $set: { organizationId: orgA._id } }
  );
  await User.updateOne({ _id: outsiderUser._id }, { $set: { organizationId: orgB._id } });

  const [alfaOne, alfaTwo, betaOne] = await Company.create([
    { name: 'Alfa Uno', organizationId: orgA._id },
    { name: 'Alfa Dos', organizationId: orgA._id },
    { name: 'Beta Uno', organizationId: orgB._id },
  ]);
  const alfaOneId = String(alfaOne._id);
  const alfaTwoId = String(alfaTwo._id);
  const betaOneId = String(betaOne._id);

  let createdByAdminId: string | null = null;
  context.after(async () => {
    await companyService.deleteCompany(alfaOneId, String(adminUser._id));
    await companyService.deleteCompany(alfaTwoId, String(adminUser._id));
    await companyService.deleteCompany(betaOneId, String(outsiderUser._id));
    if (createdByAdminId) await companyService.deleteCompany(createdByAdminId, String(adminUser._id));
    await User.deleteMany({ _id: { $in: [adminUser._id, memberUser._id, outsiderUser._id, empresarioUser._id] } });
    await Organization.deleteMany({ _id: { $in: [orgA._id, orgB._id] } });
  });

  await AuthorizationAssignment.create([
    { userId: adminUser._id, companyId: alfaOne._id, roleKey: 'admin', actorId: adminUser._id },
    { userId: memberUser._id, companyId: alfaTwo._id, roleKey: 'employee', actorId: adminUser._id },
    { userId: empresarioUser._id, companyId: alfaOne._id, roleKey: 'client', actorId: adminUser._id },
    { userId: outsiderUser._id, companyId: betaOne._id, roleKey: 'admin', actorId: outsiderUser._id },
  ]);
  // Add memberUser to alfaOne later and check privacy-scoped assignments first with adminUser
  await authorization.assignCompanyUsers(
    String(adminUser._id),
    alfaOneId,
    [String(memberUser._id)],
    'analyst'
  );

  // Privacy-scoped listCompanyAssignments: adminUser sees Alfa Uno + Alfa Dos; empresarioUser sees ONLY Alfa Uno
  const adminAssignments = await authorization.listCompanyAssignments(alfaOneId, 'es', String(adminUser._id));
  const memberForAdmin = adminAssignments.find(a => a.userId === String(memberUser._id));
  assert.equal(memberForAdmin?.emailVerified, false);
  assert.deepEqual(memberForAdmin?.memberships?.map(m => m.companyName), ['Alfa Dos', 'Alfa Uno']);

  const empresarioAssignments = await authorization.listCompanyAssignments(alfaOneId, 'es', String(empresarioUser._id));
  const memberForEmpresario = empresarioAssignments.find(a => a.userId === String(memberUser._id));
  assert.deepEqual(memberForEmpresario?.memberships?.map(m => m.companyName), ['Alfa Uno']);

  // excludeCompanyId removes already-assigned active-empresa members cleanly before pagination
  const scopeA = await authorization.resolveManagedUsersScope(String(adminUser._id), alfaOneId);
  const excludedIds = await authorization.getExcludedUserIdsForCompany(alfaOneId);
  const candidates = await userService.listManagedUsers(undefined, 1, 20, undefined, scopeA, excludedIds);
  assert.equal(candidates.pagination.totalItems, 0);

  // Compañía Administrador cannot assign outsider from Org B into Org A
  await assert.rejects(
    authorization.assignCompanyUsers(String(adminUser._id), alfaOneId, [String(outsiderUser._id)], 'analyst'),
    (error: { status?: number }) => error.status === 404
  );

  // Compañía Administrador can self-link to sibling empresa in Org A without PlatformAdmin
  await authorization.assignCompanyUsers(String(adminUser._id), alfaTwoId, [String(adminUser._id)], 'admin');
  assert.ok(await AuthorizationAssignment.exists({ userId: adminUser._id, companyId: alfaTwo._id, roleKey: 'admin' }));

  // Compañía Administrador can authorize policy management and create new sibling empresa in Org A
  await authorization.authorizePolicyManagement(String(adminUser._id), alfaOneId);
  await assert.rejects(
    authorization.authorizePolicyManagement(String(empresarioUser._id), alfaOneId),
    (error: { status?: number }) => error.status === 403
  );
  const createdEmpresa = await companyService.createCompanyForOperator(
    {
      name: 'Alfa Tres',
      business: {
        name: 'Alfa Tres S.A.',
        companyType: 'juridica',
        phone: '22224444',
        idNumber: '31015566',
        economicActivity: 'Servicios',
        geo: { provinceId: 1, cantonId: 101, districtId: 10101 },
      },
    },
    String(adminUser._id)
  );
  createdByAdminId = String(createdEmpresa._id);
  assert.equal(String((createdEmpresa as { organizationId?: mongoose.Types.ObjectId }).organizationId), String(orgA._id));

  // Compañía Administrador cannot delete user outside Org A, but CAN delete exclusive Org A user
  await assert.rejects(
    authorization.deleteManagedUser(String(adminUser._id), String(outsiderUser._id), undefined, alfaOneId),
    (error: { status?: number }) => error.status === 403
  );
  await assert.rejects(
    authorization.deleteManagedUser(String(empresarioUser._id), String(memberUser._id), undefined, alfaOneId),
    (error: { status?: number }) => error.status === 403
  );
  await authorization.deleteManagedUser(String(adminUser._id), String(memberUser._id), undefined, alfaOneId);
  assert.equal(await User.exists({ _id: memberUser._id }), null);
});

test('Phase 7: central org policy, pure RBAC, immutable admin, pending invite guard, and multi-org scope', async context => {
  const [ownerA, ownerB, empresario, outsider] = await User.create([
    { name: 'P7 Owner A', email: 'p7-owner-a@alfa.test', passwordHash: 'test', provider: 'local', emailVerified: true, companyIds: [] },
    { name: 'P7 Owner B', email: 'p7-owner-b@beta.test', passwordHash: 'test', provider: 'local', emailVerified: true, companyIds: [] },
    { name: 'P7 Empresario', email: 'p7-empresario@alfa.test', passwordHash: 'test', provider: 'local', emailVerified: true, companyIds: [] },
    { name: 'P7 Outsider', email: 'p7-outsider@beta.test', passwordHash: 'test', provider: 'local', emailVerified: true, companyIds: [] },
  ]);
  const orgA = await authorization.createOrganizationForAccount('P7 Org A', String(ownerA._id));
  const orgB = await authorization.createOrganizationForAccount('P7 Org B', String(ownerB._id));
  await User.updateMany({ _id: { $in: [ownerA._id, empresario._id] } }, { $set: { organizationId: orgA._id } }).exec();
  await User.updateMany({ _id: { $in: [ownerB._id, outsider._id] } }, { $set: { organizationId: orgB._id } }).exec();

  const [empA1, empB1] = await Company.create([
    { name: 'P7 Alfa 1', organizationId: orgA._id },
    { name: 'P7 Beta 1', organizationId: orgB._id },
  ]);
  let empA2Id: string | null = null;
  context.after(async () => {
    await PendingCompanyInvitation.deleteMany({ companyId: empA1._id });
    await companyService.deleteCompany(String(empA1._id), String(ownerA._id));
    if (empA2Id) await companyService.deleteCompany(empA2Id, String(ownerA._id));
    await companyService.deleteCompany(String(empB1._id), String(ownerB._id));
    await AuthorizationRole.deleteMany({ organizationId: { $in: [orgA._id, orgB._id] } });
    await AuthorizationPolicy.deleteMany({ organizationId: { $in: [orgA._id, orgB._id] } });
    await User.deleteMany({ _id: { $in: [ownerA._id, ownerB._id, empresario._id, outsider._id] } });
    await Organization.deleteMany({ _id: { $in: [orgA._id, orgB._id] } });
  });

  await AuthorizationAssignment.create([
    { userId: ownerA._id, companyId: empA1._id, roleKey: 'admin', actorId: ownerA._id },
    { userId: empresario._id, companyId: empA1._id, roleKey: 'client', actorId: ownerA._id },
    { userId: ownerB._id, companyId: empB1._id, roleKey: 'admin', actorId: ownerB._id },
  ]);

  // Immutable admin grants reject tamper with 403
  const policyA = await authorization.getPolicyResponse(String(empA1._id));
  await assert.rejects(
    authorization.updatePolicy(
      String(ownerA._id),
      String(empA1._id),
      policyA.revision,
      policyA.grants.filter(g => !(g.roleKey === 'admin' && g.resourceKey === 'report' && g.actionKey === 'read'))
    ),
    (error: { status?: number }) => error.status === 403
  );

  // Grant organization:manage_roles + organization:create_company to client (Empresario)
  const updatedGrants = [
    ...policyA.grants,
    { roleKey: 'client', resourceKey: 'organization', actionKey: 'manage_roles' },
    { roleKey: 'client', resourceKey: 'organization', actionKey: 'create_company' },
  ];
  const updatedPolicy = await authorization.updatePolicy(
    String(ownerA._id),
    String(empA1._id),
    policyA.revision,
    updatedGrants
  );

  // Pure permission-driven RBAC: Empresario with manage_roles creates & deletes custom role
  const createdRole = await authorization.createCompanyRole(
    String(empresario._id),
    String(empA1._id),
    'Auditor P7',
    [{ resourceKey: 'report', actionKey: 'read' }]
  );
  // Creating a sibling empresa via activeCompanyId targets Org A and shares central policy
  const empA2 = await companyService.createCompanyForOperator(
    {
      name: 'P7 Alfa 2',
      business: {
        name: 'P7 Alfa 2 S.A.',
        companyType: 'juridica',
        phone: '22225555',
        idNumber: '31016677',
        economicActivity: 'Servicios',
        geo: { provinceId: 1, cantonId: 101, districtId: 10101 },
      },
    },
    String(empresario._id),
    undefined,
    String(empA1._id)
  );
  empA2Id = String(empA2._id);
  assert.equal(String((empA2 as { organizationId?: mongoose.Types.ObjectId }).organizationId), String(orgA._id));
  const policyA2 = await authorization.getPolicyResponse(empA2Id);
  assert.equal(policyA2.revision, updatedPolicy.revision);
  const rolesA2 = await authorization.listCompanyRoles(empA2Id);
  assert.ok(rolesA2.some(r => r.key === createdRole.key));

  // PendingCompanyInvitation blocks custom role deletion with 409
  await PendingCompanyInvitation.create({
    companyId: empA1._id,
    email: 'pending-p7@alfa.test',
    name: 'Pending P7',
    roleKey: createdRole.key,
    requestedBy: ownerA._id,
    tokenHash: randomBytes(32).toString('hex'),
    expiresAt: new Date(Date.now() + 86_400_000),
  });
  await assert.rejects(
    authorization.deleteCompanyRole(String(empresario._id), String(empA1._id), createdRole.key),
    (error: { status?: number }) => error.status === 409
  );
  await PendingCompanyInvitation.deleteMany({ companyId: empA1._id });

  // Deleting custom role succeeds cleanly; deleting unused base role advances policy revision & history
  await authorization.deleteCompanyRole(String(empresario._id), String(empA1._id), createdRole.key);
  const revisionBeforeDelete = (await authorization.getPolicyResponse(String(empA1._id))).revision;
  await authorization.deleteCompanyRole(String(empresario._id), String(empA1._id), 'analyst');
  const afterDelete = await authorization.getPolicyResponse(String(empA1._id));
  assert.ok(afterDelete.revision > revisionBeforeDelete);
  const restored = await authorization.restorePolicyRevision(
    String(ownerA._id),
    String(empA1._id),
    updatedPolicy.revision,
    afterDelete.revision
  );
  assert.ok(!restored.grants.some(g => g.roleKey === createdRole.key || g.roleKey === 'analyst'));

  // listManagedUsers supports plural organizationIds
  const multiOrg = await userService.listManagedUsers(undefined, 1, 20, undefined, {
    organizationId: String(orgA._id),
    organizationIds: [String(orgA._id), String(orgB._id)],
    companyIds: [String(empA1._id), String(empB1._id)],
    assignedUserIds: [],
  });
  const emails = multiOrg.data.map(u => u.email);
  assert.ok(emails.includes('p7-owner-a@alfa.test'));
  assert.ok(emails.includes('p7-owner-b@beta.test'));
});

test('enforces RBAC hardening (VULN-01..07,09, A1, A4, A6) and Organization authzRevision monotonicity', async context => {
  const { default: cookieParser } = await import('cookie-parser');
  const { signSession } = await import('../utils/sessionToken.js');
  const { SESSION_COOKIE_NAME } = await import('../utils/sessionUtils.js');
  const authorizationRoutes = (await import('../routes/authorizationRoutes.js')).default;
  const geoRoutes = (await import('../routes/geoRoutes.js')).default;
  const tableDataRoutes = (await import('../routes/tableDataRoutes.js')).default;
  const virtualParamRoutes = (await import('../routes/virtualParamRoutes.js')).default;
  const userViewPreferenceRoutes = (await import('../routes/userViewPreferenceRoutes.js')).default;
  const { AUTHZ_REVISION_HEADER } = await import('../utils/authzRevisionHeader.js');
  const { requireAuth } = await import('../middlewares/requireAuth.js');

  const ownerX = await User.create({
    name: 'Hardening Owner X',
    email: 'hardening-owner-x@example.test',
    passwordHash: 'hash',
    provider: 'local',
    emailVerified: true,
    companyIds: [],
  });
  const ownerY = await User.create({
    name: 'Hardening Owner Y',
    email: 'hardening-owner-y@example.test',
    passwordHash: 'hash',
    provider: 'local',
    emailVerified: true,
    companyIds: [],
  });
  const singleAdmin = await User.create({
    name: 'Single Admin X1',
    email: 'single-admin-x1@example.test',
    passwordHash: 'hash',
    provider: 'local',
    emailVerified: true,
    companyIds: [],
  });
  const roleManager = await User.create({
    name: 'Delegated Role Manager',
    email: 'role-manager-x@example.test',
    passwordHash: 'hash',
    provider: 'local',
    emailVerified: true,
    companyIds: [],
  });
  const sharedMember = await User.create({
    name: 'Shared Member X1 X2',
    email: 'shared-member-x@example.test',
    passwordHash: 'hash',
    provider: 'local',
    emailVerified: true,
    companyIds: [],
  });
  const limitedViewer = await User.create({
    name: 'Limited Viewer',
    email: 'limited-viewer-x1@example.test',
    passwordHash: 'hash',
    provider: 'local',
    emailVerified: true,
    companyIds: [],
  });
  const victimUser = await User.create({
    name: 'Victim User Y',
    email: 'victim-y@example.test',
    passwordHash: 'hash',
    provider: 'local',
    emailVerified: true,
    companyIds: [],
  });

  const orgX = await Organization.create({ name: 'Hardening Org X', ownerUserId: ownerX._id });
  const orgY = await Organization.create({ name: 'Hardening Org Y', ownerUserId: ownerY._id });
  const [compX1, compX2, compY1] = await Company.create([
    { name: 'Hardening X1', organizationId: orgX._id },
    { name: 'Hardening X2', organizationId: orgX._id },
    { name: 'Hardening Y1', organizationId: orgY._id },
  ]);

  await User.updateMany(
    { _id: { $in: [ownerX._id, singleAdmin._id, roleManager._id, sharedMember._id, limitedViewer._id] } },
    { $set: { organizationId: orgX._id } }
  ).exec();
  await User.updateMany(
    { _id: { $in: [ownerY._id, victimUser._id] } },
    { $set: { organizationId: orgY._id } }
  ).exec();

  await AuthorizationAssignment.create([
    { userId: ownerX._id, companyId: compX1._id, roleKey: 'admin', actorId: ownerX._id },
    { userId: ownerX._id, companyId: compX2._id, roleKey: 'admin', actorId: ownerX._id },
    { userId: singleAdmin._id, companyId: compX1._id, roleKey: 'admin', actorId: ownerX._id },
    { userId: roleManager._id, companyId: compX1._id, roleKey: 'client', actorId: ownerX._id },
    { userId: sharedMember._id, companyId: compX1._id, roleKey: 'employee', actorId: ownerX._id },
    { userId: sharedMember._id, companyId: compX2._id, roleKey: 'employee', actorId: ownerX._id },
    { userId: limitedViewer._id, companyId: compX1._id, roleKey: 'analyst', actorId: ownerX._id },
    { userId: ownerY._id, companyId: compY1._id, roleKey: 'admin', actorId: ownerY._id },
    { userId: victimUser._id, companyId: compY1._id, roleKey: 'employee', actorId: ownerY._id },
  ]);

  const extDbX1 = await ExternalDb.create({
    name: 'Hardening DB X1',
    companyId: compX1._id,
    endpointUrl: 'https://example.test/hardening-x1',
    tables: [{ name: 'Cliente', params: [{ name: 'Id', type: 'string', isKey: true }] }],
  });

  context.after(async () => {
    await PendingCompanyInvitation.deleteMany({ companyId: { $in: [compX1._id, compX2._id] } }).exec();
    await ExternalDb.deleteOne({ _id: extDbX1._id }).exec();
    await companyService.deleteCompany(String(compX1._id), String(ownerX._id));
    await companyService.deleteCompany(String(compX2._id), String(ownerX._id));
    await companyService.deleteCompany(String(compY1._id), String(ownerY._id));
  });

  // Grant client organization:manage_roles ONLY (not manage_other_companies)
  const initialPolicyX = await authorization.getPolicyResponse(String(compX1._id));
  const orgRevBefore = Number((await Organization.findById(orgX._id).select('authzRevision').lean().exec())?.authzRevision ?? 1);

  // VULN-01: 0-op savePolicy does not advance policy revision or authzRevision
  const noopSaved = await authorization.updatePolicy(
    String(ownerX._id),
    String(compX1._id),
    initialPolicyX.revision,
    initialPolicyX.grants
  );
  assert.equal(noopSaved.revision, initialPolicyX.revision);
  const orgRevAfterNoop = Number((await Organization.findById(orgX._id).select('authzRevision').lean().exec())?.authzRevision ?? 1);
  assert.equal(orgRevAfterNoop, orgRevBefore);

  const nextGrantsMap = new Map(
    initialPolicyX.grants
      .filter(
        g =>
          !(
            g.roleKey === 'analyst' &&
            ((g.resourceKey === 'data_viewer' && g.actionKey === 'download') ||
              (g.resourceKey === 'virtual_parameter' && g.actionKey === 'update'))
          )
      )
      .map(g => [`${g.roleKey}:${g.resourceKey}:${g.actionKey}`, g] as const)
  );
  for (const g of [
    { roleKey: 'client', resourceKey: 'organization', actionKey: 'manage_roles' },
    { roleKey: 'analyst', resourceKey: 'data_viewer', actionKey: 'read' },
    { roleKey: 'analyst', resourceKey: 'data_viewer', actionKey: 'update' },
    { roleKey: 'analyst', resourceKey: 'virtual_parameter', actionKey: 'read' },
  ]) {
    nextGrantsMap.set(`${g.roleKey}:${g.resourceKey}:${g.actionKey}`, g);
  }
  const policyWithRoleManager = await authorization.updatePolicy(
    String(ownerX._id),
    String(compX1._id),
    initialPolicyX.revision,
    [...nextGrantsMap.values()]
  );
  assert.equal(policyWithRoleManager.revision, initialPolicyX.revision + 1);

  // Non-owner with manage_roles only cannot see or grant manage_other_companies
  const managerPolicyView = await authorization.getPolicyResponse(String(compX1._id), String(roleManager._id));
  const orgEntry = managerPolicyView.catalog.find(c => c.resourceKey === 'organization');
  assert.ok(orgEntry && !orgEntry.actions.includes('manage_other_companies'));
  await assert.rejects(
    authorization.updatePolicy(String(roleManager._id), String(compX1._id), policyWithRoleManager.revision, [
      ...policyWithRoleManager.grants,
      { roleKey: 'client', resourceKey: 'organization', actionKey: 'manage_other_companies' },
    ]),
    (err: { status?: number }) => err.status === 403
  );
  await assert.rejects(
    authorization.restorePolicyRevision(
      String(roleManager._id),
      String(compX1._id),
      initialPolicyX.revision,
      policyWithRoleManager.revision
    ),
    (err: { status?: number }) => err.status === 403
  );

  // VULN-02 & VULN-03: single-company admin cannot invite to compX2 or delete user belonging to compX2
  await assert.rejects(
    authorization.assertCanCreateCompanyUserInvitation(String(singleAdmin._id), String(compX2._id), 'employee'),
    (err: { status?: number }) => err.status === 403
  );
  await assert.rejects(
    authorization.deleteManagedUser(String(singleAdmin._id), String(sharedMember._id)),
    (err: { status?: number }) => err.status === 403
  );

  // VULN-07: listUserMembershipOptions without companyId cannot expose foreign-org user (404)
  await assert.rejects(
    authorization.listUserMembershipOptions(String(ownerX._id), String(victimUser._id)),
    (err: { status?: number }) => err.status === 404
  );

  // A6: actor whose personal org is Org Y but activeCompanyId is Comp X1 gets Org X capabilities only
  await AuthorizationAssignment.create({
    userId: victimUser._id,
    companyId: compX1._id,
    roleKey: 'employee',
    actorId: ownerX._id,
  });
  const foreignActiveCaps = await authorization.getAccountCapabilities(String(victimUser._id), String(compX1._id));
  assert.equal(foreignActiveCaps.isOrganizationOwner, false);
  assert.equal(foreignActiveCaps.canManageUsers, false);
  assert.equal(foreignActiveCaps.canManageRoles, false);
  const ownActiveCaps = await authorization.getAccountCapabilities(String(victimUser._id), String(compY1._id));
  assert.equal(ownActiveCaps.isOrganizationOwner, false);
  await AuthorizationAssignment.deleteOne({ userId: victimUser._id, companyId: compX1._id }).exec();

  // A4: Pending invitation appears in listCompanyAssignments and revoking emits log + bumps authzRevision
  const inv = await PendingCompanyInvitation.create({
    companyId: compX1._id,
    email: 'pending-revoke@example.test',
    name: 'Invitado Pendiente',
    roleKey: 'employee',
    requestedBy: ownerX._id,
    tokenHash: randomBytes(32).toString('hex'),
    expiresAt: new Date(Date.now() + 86_400_000),
  });
  const assignmentsBeforeRevoke = await authorization.listCompanyAssignments(String(compX1._id));
  const pendingRow = assignmentsBeforeRevoke.find(item => item.pendingInvitationId === String(inv._id));
  assert.ok(pendingRow && pendingRow.invitationStatus === 'pending');

  const revBeforeInvRevoke = Number((await Organization.findById(orgX._id).select('authzRevision').lean().exec())?.authzRevision ?? 1);
  await authorization.revokeCompanyInvitation(String(singleAdmin._id), String(inv._id), undefined, String(compX1._id));
  const revAfterInvRevoke = Number((await Organization.findById(orgX._id).select('authzRevision').lean().exec())?.authzRevision ?? 1);
  assert.ok(revAfterInvRevoke > revBeforeInvRevoke);
  const revokedLogs = await companyLogEvents(String(compX1._id), {
    actionCode: 'managed_user.invitation.revoked',
    'entity.id': String(inv._id),
  });
  assert.equal(revokedLogs.length, 1);

  // HTTP Integration: VULN-04 (/geo/sync), VULN-05 (excludeCompanyId), VULN-06, A3, /view-preferences, X-Databi-Authz-Rev
  const prevCronSecret = process.env.CRON_SECRET;
  process.env.CRON_SECRET = 'hardening-cron-secret';
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/authorization', authorizationRoutes);
  app.use('/geo', geoRoutes);
  app.use('/table-data', requireAuth, tableDataRoutes);
  app.use('/virtual-params', requireAuth, virtualParamRoutes);
  app.use('/view-preferences', requireAuth, userViewPreferenceRoutes);
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const status = typeof (error as { status?: unknown })?.status === 'number'
      ? (error as { status: number }).status
      : 500;
    res.status(status).json({ error: 'request failed' });
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const addr = server.address();
    assert.ok(addr && typeof addr !== 'string');
    const base = `http://127.0.0.1:${addr.port}`;
    const cookieFor = (u: typeof ownerX) =>
      `${SESSION_COOKIE_NAME}=${signSession({
        user: { id: String(u._id), name: u.name, email: u.email, companyIds: [], provider: 'local' },
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
        provider: 'local',
      })}`;

    // VULN-04: geo sync rejects unauthenticated cron calls
    const geoSyncUnauth = await fetch(`${base}/geo/sync`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(geoSyncUnauth.status, 401);
    const postalSyncUnauth = await fetch(`${base}/geo/codigos-postales/sync`, { method: 'POST' });
    assert.equal(postalSyncUnauth.status, 401);

    // VULN-05: single-company admin cannot probe compX2 exclusion
    const probeOther = await fetch(`${base}/authorization/users?companyId=${compX1._id}&excludeCompanyId=${compX2._id}`, {
      headers: { Cookie: cookieFor(singleAdmin) },
    });
    assert.equal(probeOther.status, 403);

    // VULN-06 & A3: limitedViewer has data_viewer:update & virtual_parameter:read, NOT data_viewer:download or virtual_parameter:update
    const tplRes = await fetch(
      `${base}/table-data/${extDbX1._id}/Cliente/parameter-template?parameterName=segment&parameterType=text`,
      {
        headers: { Cookie: cookieFor(limitedViewer) },
      }
    );
    assert.equal(tplRes.status, 403);
    const editParamsRes = await fetch(`${base}/table-data/${extDbX1._id}/Cliente/ROW1/params`, {
      method: 'PATCH',
      headers: { Cookie: cookieFor(limitedViewer), 'Content-Type': 'application/json' },
      body: JSON.stringify({ values: { alias: 'x' } }),
    });
    assert.equal(editParamsRes.status, 403);

    // Cross-company view-preferences rejected by companyAuthorizationFacade
    const crossPref = await fetch(`${base}/view-preferences/table/${extDbX1._id}/Cliente?companyId=${compY1._id}`, {
      headers: { Cookie: cookieFor(ownerY) },
    });
    assert.equal(crossPref.status, 403);

    // X-Databi-Authz-Rev header & JSON authzRevision bump across role creation
    const permRes1 = await fetch(`${base}/authorization/permissions?companyId=${compX1._id}`, {
      headers: { Cookie: cookieFor(ownerX) },
    });
    assert.equal(permRes1.status, 200);
    const headerRev1 = permRes1.headers.get(AUTHZ_REVISION_HEADER.toLowerCase());
    const permBody1 = (await permRes1.json()) as { authzRevision?: string };
    assert.ok(headerRev1 && headerRev1.startsWith(`${orgX._id}:`));
    assert.equal(permBody1.authzRevision, headerRev1);

    await authorization.createCompanyRole(String(ownerX._id), String(compX1._id), 'Observer Role Rev', [
      { resourceKey: 'report', actionKey: 'read' },
    ]);
    const permRes2 = await fetch(`${base}/authorization/permissions?companyId=${compX1._id}`, {
      headers: { Cookie: cookieFor(ownerX) },
    });
    const headerRev2 = permRes2.headers.get(AUTHZ_REVISION_HEADER.toLowerCase());
    assert.ok(headerRev2 && Number(headerRev2.split(':')[1]) > Number(headerRev1.split(':')[1]));
  } finally {
    if (prevCronSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = prevCronSecret;
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});

test('removing a user from an empresa retains legacy and previously-revoked Compañía members while preserving cross-org isolation', async context => {
  const [ownerMain, ownerForeign, legacyAssigned, preRevokedAuditUser, preRevokedCompanyIdsUser, foreignAuditedUser] =
    await User.create([
      { name: 'Legacy Retention Owner', email: 'retention-owner@example.test', passwordHash: 'test', provider: 'local', emailVerified: true, companyIds: [] },
      { name: 'Retention Foreign Owner', email: 'retention-foreign-owner@example.test', passwordHash: 'test', provider: 'local', emailVerified: true, companyIds: [] },
      { name: 'Legacy Assigned Member', email: 'legacy-assigned@example.test', passwordHash: 'test', provider: 'local', emailVerified: true, companyIds: [] },
      { name: 'Previously Revoked Audit Member', email: 'prerevoked-audit@example.test', passwordHash: 'test', provider: 'local', emailVerified: true, companyIds: [] },
      { name: 'Previously Revoked Legacy CompanyIds', email: 'prerevoked-cids@example.test', passwordHash: 'test', provider: 'local', emailVerified: true, companyIds: [] },
      { name: 'Foreign Audited Outsider', email: 'foreign-audited@example.test', passwordHash: 'test', provider: 'local', emailVerified: true, companyIds: [] },
    ]);

  const orgMain = await Organization.create({ name: 'Retention Main Org', ownerUserId: ownerMain._id });
  const orgForeign = await Organization.create({ name: 'Retention Foreign Org', ownerUserId: ownerForeign._id });
  await authorization.seedOrganizationRoles(orgMain._id as mongoose.Types.ObjectId);
  await authorization.seedOrganizationRoles(orgForeign._id as mongoose.Types.ObjectId);
  await User.updateOne({ _id: ownerMain._id }, { $set: { organizationId: orgMain._id } }).exec();
  await User.updateMany(
    { _id: { $in: [ownerForeign._id, foreignAuditedUser._id] } },
    { $set: { organizationId: orgForeign._id } }
  ).exec();

  const [compMain, compForeign] = await Company.create([
    { name: 'Retention Empresa Main', organizationId: orgMain._id },
    { name: 'Retention Empresa Foreign', organizationId: orgForeign._id },
  ]);
  await User.updateOne({ _id: preRevokedCompanyIdsUser._id }, { $set: { companyIds: [compMain._id] } }).exec();

  context.after(async () => {
    await companyService.deleteCompany(String(compMain._id), String(ownerMain._id));
    await companyService.deleteCompany(String(compForeign._id), String(ownerForeign._id));
    await User.deleteMany({
      _id: {
        $in: [
          ownerMain._id,
          ownerForeign._id,
          legacyAssigned._id,
          preRevokedAuditUser._id,
          preRevokedCompanyIdsUser._id,
          foreignAuditedUser._id,
        ],
      },
    });
    await Organization.deleteMany({ _id: { $in: [orgMain._id, orgForeign._id] } });
  });

  await AuthorizationAssignment.create([
    { userId: ownerMain._id, companyId: compMain._id, roleKey: 'admin', actorId: ownerMain._id },
    { userId: ownerForeign._id, companyId: compForeign._id, roleKey: 'admin', actorId: ownerForeign._id },
    { userId: legacyAssigned._id, companyId: compMain._id, roleKey: 'employee', actorId: ownerMain._id },
    { userId: foreignAuditedUser._id, companyId: compForeign._id, roleKey: 'employee', actorId: ownerForeign._id },
  ]);
  await AuthorizationAssignmentAudit.create([
    { actorId: ownerMain._id, targetUserId: preRevokedAuditUser._id, companyId: compMain._id, action: 'revoke', oldRoleKey: 'analyst' },
    { actorId: ownerMain._id, targetUserId: foreignAuditedUser._id, companyId: compMain._id, action: 'revoke', oldRoleKey: 'employee' },
  ]);

  // 1. Removing the only empresa assignment from an un-orged legacy user keeps them in Compañía & persists organizationId
  await authorization.removeCompanyAssignment(String(ownerMain._id), String(compMain._id), String(legacyAssigned._id));
  assert.equal(await AuthorizationAssignment.exists({ userId: legacyAssigned._id, companyId: compMain._id }), null);
  const refreshedLegacy = await User.findById(legacyAssigned._id).select('organizationId').lean().exec();
  assert.equal(String(refreshedLegacy?.organizationId), String(orgMain._id));

  const scopeAfterRemove = await authorization.resolveManagedUsersScope(String(ownerMain._id), String(compMain._id));
  const companyUsers = await userService.listManagedUsers(undefined, 1, 20, undefined, scopeAfterRemove);
  const companyEmails = companyUsers.data.map(u => u.email);
  assert.ok(companyEmails.includes('legacy-assigned@example.test'), 'Removed legacy user stays in Miembros de compañía');
  assert.ok(companyEmails.includes('prerevoked-audit@example.test'), 'Pre-revoked un-orged user recovers via audit');
  assert.ok(companyEmails.includes('prerevoked-cids@example.test'), 'Pre-revoked un-orged user recovers via legacy companyIds');
  assert.ok(!companyEmails.includes('foreign-audited@example.test'), 'Foreign org user stays strictly isolated');

  // 2. All three retained/recovered users appear under excludeCompanyId ("Desde compañía") & membership options
  const excludedIds = await authorization.getExcludedUserIdsForCompany(String(compMain._id));
  const addable = await userService.listManagedUsers(undefined, 1, 20, undefined, scopeAfterRemove, excludedIds);
  const addableEmails = addable.data.map(u => u.email);
  assert.ok(addableEmails.includes('legacy-assigned@example.test'));
  assert.ok(addableEmails.includes('prerevoked-audit@example.test'));
  assert.ok(addableEmails.includes('prerevoked-cids@example.test'));
  assert.ok(!addableEmails.includes('foreign-audited@example.test'));

  const optionsRevokedAudit = await authorization.listUserMembershipOptions(
    String(ownerMain._id),
    String(preRevokedAuditUser._id),
    undefined,
    String(compMain._id)
  );
  assert.equal(optionsRevokedAudit[0]?.canAdd, true);
  await assert.rejects(
    authorization.listUserMembershipOptions(String(ownerMain._id), String(foreignAuditedUser._id), undefined, String(compMain._id)),
    (err: { status?: number }) => err.status === 404
  );

  // 3. Re-assigning previously removed legacy users succeeds & deleting unassigned legacy user from Compañía works
  await authorization.assignCompanyUsers(
    String(ownerMain._id),
    String(compMain._id),
    [String(legacyAssigned._id), String(preRevokedAuditUser._id)],
    'analyst'
  );
  assert.equal(await AuthorizationAssignment.countDocuments({ companyId: compMain._id, roleKey: 'analyst' }), 2);

  await authorization.deleteManagedUser(String(ownerMain._id), String(preRevokedCompanyIdsUser._id), undefined, String(compMain._id));
  assert.equal(await User.exists({ _id: preRevokedCompanyIdsUser._id }), null);
});
