import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { randomBytes } from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import bcrypt from 'bcryptjs';
import express, { type NextFunction, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

process.env.SESSION_SECRET ??= randomBytes(32).toString('hex');
process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);

const replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
process.env.TENANT_CLUSTER_URI = replicaSet.getUri();
await mongoose.connect(replicaSet.getUri(), { dbName: 'rbac_facade_logger_gaps' });

const { AuthorizationAssignment, AuthorizationRole } = await import(
  '../models/authorizationModels.js'
);
const { Company } = await import('../models/companyModel.js');
const { default: ExternalDb } = await import('../models/externalDbModel.js');
const { Organization } = await import('../models/organizationModel.js');
const { ReportTemplate } = await import('../models/reportTemplateModel.js');
const { User } = await import('../models/userModel.js');
const { default: VirtualParamModel } = await import('../models/virtualParamModel.js');
const { MultiDbManager } = await import('../utils/multiDbManager.js');
const { default: DynamicModelRegistry } = await import('../utils/dynamicModelRegistry.js');
const { getTenantConnection } = await import('../utils/tenantConnection.js');
const { AUTHZ_REVISION_HEADER, bumpOrganizationAuthzRevision } = await import(
  '../utils/authzRevisionHeader.js'
);
const authorizationController = await import('../controllers/authorizationController.js');
const { default: reportTemplateRoutes } = await import('../routes/reportTemplateRoutes.js');
const { default: tableDataRoutes } = await import('../routes/tableDataRoutes.js');
const authService = await import('../services/authService.js');
const authorization = await import('../services/authorizationService.js');
const { companyAuthorizationFacade } = await import(
  '../services/companyAuthorizationFacade.js'
);
const { getCompanyLogModels } = await import('../services/logService.js');
const { updateDataViewerParameterBatch } = await import('../services/virtualParamService.js');

let seq = 0;

async function createUser(
  label: string,
  extra: Partial<{
    organizationId: mongoose.Types.ObjectId;
    companyIds: mongoose.Types.ObjectId[];
    provider: 'local' | 'google';
    passwordHash: string | undefined;
    emailVerified: boolean;
  }> = {}
) {
  seq += 1;
  const hasPasswordHashKey = Object.prototype.hasOwnProperty.call(extra, 'passwordHash');
  return User.create({
    name: label,
    email: `gaps-${seq}-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}@example.test`,
    provider: extra.provider ?? 'local',
    emailVerified: extra.emailVerified ?? true,
    companyIds: extra.companyIds ?? [],
    ...(hasPasswordHashKey
      ? extra.passwordHash !== undefined
        ? { passwordHash: extra.passwordHash }
        : {}
      : { passwordHash: 'test' }),
    ...(extra.organizationId ? { organizationId: extra.organizationId } : {}),
  });
}

async function createTenantOrg(name: string) {
  seq += 1;
  const owner = await createUser(`${name} Owner`);
  const org = await Organization.create({ name, ownerUserId: owner._id });
  await User.updateOne({ _id: owner._id }, { $set: { organizationId: org._id } }).exec();
  const dataDbName = `tenant_gaps_${seq}`;
  const company = await Company.create({
    name: `${name} Co`,
    organizationId: org._id,
    dataDbName,
  });
  await authorization.getPolicyResponse(String(company._id));
  await AuthorizationAssignment.create({
    userId: owner._id,
    companyId: company._id,
    roleKey: 'admin',
    actorId: owner._id,
  });
  return { owner, org, company, dataDbName };
}

async function createUserWithCustomRole(
  ownerId: string,
  companyId: string,
  roleName: string,
  permissions: Array<{ resourceKey: string; actionKey: string }>
) {
  const role = await authorization.createCompanyRole(ownerId, companyId, roleName, permissions);
  const user = await createUser(roleName);
  await AuthorizationAssignment.create({
    userId: user._id,
    companyId,
    roleKey: role.key,
    actorId: ownerId,
  });
  return { user, role };
}

function sendHttpRequest(
  port: number,
  method: string,
  path: string,
  headers: Record<string, string> = {}
): Promise<{ statusCode: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port, method, path, headers },
      res => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', chunk => {
          body += chunk;
        });
        res.on('end', () => {
          resolve({ statusCode: res.statusCode ?? 0, body });
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

after(async () => {
  await MultiDbManager.getInstance().closeAll();
  await mongoose.disconnect();
  await replicaSet.stop();
});

test('1. Facade enforces allOf vs anyOf on partial permissions', async () => {
  const { owner, company } = await createTenantOrg('Facade Partial');
  const ownerId = String(owner._id);
  const companyId = String(company._id);

  // Actor holding only report_template:delete (missing report_snapshot:delete)
  const { user: templateOnlyUser } = await createUserWithCustomRole(
    ownerId,
    companyId,
    'Template Delete Only',
    [{ resourceKey: 'report_template', actionKey: 'delete' }]
  );

  const templateDeletePermissions = [
    { resource: 'report_template', action: 'delete' },
    { resource: 'report_snapshot', action: 'delete' },
  ] as const;

  await assert.rejects(
    companyAuthorizationFacade.authorize({
      actorId: String(templateOnlyUser._id),
      target: { kind: 'company', companyId },
      requirement: { kind: 'allOf', permissions: templateDeletePermissions },
    }),
    (err: { status?: number }) => err.status === 403,
    'allOf must reject when report_snapshot:delete is missing'
  );

  const anyOfAllowed = await companyAuthorizationFacade.authorize({
    actorId: String(templateOnlyUser._id),
    target: { kind: 'company', companyId },
    requirement: { kind: 'anyOf', permissions: templateDeletePermissions },
  });
  assert.equal(anyOfAllowed.companyId, companyId);

  // Actor holding data_viewer:read + data_viewer:download (missing virtual_parameter:read)
  const { user: viewerOnlyUser } = await createUserWithCustomRole(
    ownerId,
    companyId,
    'Viewer Read Download Only',
    [
      { resourceKey: 'data_viewer', actionKey: 'read' },
      { resourceKey: 'data_viewer', actionKey: 'download' },
    ]
  );

  await assert.rejects(
    companyAuthorizationFacade.authorize({
      actorId: String(viewerOnlyUser._id),
      target: { kind: 'company', companyId },
      requirement: {
        kind: 'allOf',
        permissions: [
          { resource: 'data_viewer', action: 'download' },
          { resource: 'data_viewer', action: 'read' },
          { resource: 'virtual_parameter', action: 'read' },
        ],
      },
    }),
    (err: { status?: number }) => err.status === 403,
    'allOf must enforce all-params-template contract requiring virtual_parameter:read'
  );
});

test('2. Route-level RBAC middleware rejects partial permissions with 403 on hardened endpoints', async t => {
  const { owner, company } = await createTenantOrg('Route Hardening');
  const ownerId = String(owner._id);
  const companyId = String(company._id);

  const { user: templateOnlyUser } = await createUserWithCustomRole(
    ownerId,
    companyId,
    'Route Template Delete Only',
    [{ resourceKey: 'report_template', actionKey: 'delete' }]
  );
  const { user: viewerOnlyUser } = await createUserWithCustomRole(
    ownerId,
    companyId,
    'Route Viewer Only',
    [
      { resourceKey: 'data_viewer', actionKey: 'read' },
      { resourceKey: 'data_viewer', actionKey: 'download' },
    ]
  );

  const externalDb = await ExternalDb.create({
    name: 'Hardened Source',
    companyId: company._id,
    typeOfOrigin: 'quickbooks_desktop',
    endpointUrl: 'https://example.test/qb',
    tables: [
      {
        name: 'Customers',
        params: [{ name: 'Id', type: 'string', isKey: true }],
      },
    ],
  });

  const template = await ReportTemplate.create({
    companyId: company._id,
    externalDbId: externalDb._id,
    name: 'Hardened Template',
    module: 'sales',
    reportKey: 'sales_summary',
    filters: {},
    createdBy: owner._id,
  });

  const app = express();
  app.use(express.json());
  app.use((req: Request, _res: Response, next: NextFunction) => {
    const actorHeader = req.headers['x-test-actor-id'];
    if (typeof actorHeader === 'string' && actorHeader.length > 0) {
      req.authSession = {
        user: {
          id: actorHeader,
          email: 'actor@example.test',
          name: 'Actor',
          companyIds: [companyId],
          provider: 'local',
        },
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
        provider: 'local',
      };
    }
    next();
  });
  app.use('/report-templates', reportTemplateRoutes);
  app.use('/table-data', tableDataRoutes);
  app.use((err: { status?: number; message?: string }, _req: Request, res: Response, _next: NextFunction) => {
    res.status(err.status ?? 500).json({ error: err.message ?? 'error' });
  });

  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    await new Promise<void>(resolve => server.close(() => resolve()));
  });
  const { port } = server.address() as AddressInfo;

  // DELETE /report-templates/:id without report_snapshot:delete -> 403
  const deleteRes = await sendHttpRequest(
    port,
    'DELETE',
    `/report-templates/${String(template._id)}`,
    { 'x-test-actor-id': String(templateOnlyUser._id) }
  );
  assert.equal(deleteRes.statusCode, 403);
  const stillExists = await ReportTemplate.exists({ _id: template._id });
  assert.ok(stillExists, 'Template must not be deleted when middleware denies with 403');

  // GET /table-data/:externalDbId/:tableName/all-params-template without virtual_parameter:read -> 403
  const templateDownloadRes = await sendHttpRequest(
    port,
    'GET',
    `/table-data/${String(externalDb._id)}/Customers/all-params-template`,
    { 'x-test-actor-id': String(viewerOnlyUser._id) }
  );
  assert.equal(templateDownloadRes.statusCode, 403);
});

test('3. authorizationController.getPolicy 403 never leaks foreign X-Databi-Authz-Rev header', async () => {
  const tenantA = await createTenantOrg('Policy Leak Org A');
  const tenantB = await createTenantOrg('Policy Leak Org B');

  await bumpOrganizationAuthzRevision(tenantB.org._id as mongoose.Types.ObjectId);
  await bumpOrganizationAuthzRevision(tenantB.org._id as mongoose.Types.ObjectId);

  const foreignUser = await createUser('Foreign User', {
    organizationId: tenantA.org._id as mongoose.Types.ObjectId,
  });

  const setHeaderCalls: Array<{ name: string; value: unknown }> = [];
  let jsonCalled = false;

  const req = {
    authSession: {
      user: {
        id: String(foreignUser._id),
        email: foreignUser.email,
        name: foreignUser.name,
        companyIds: [],
        provider: 'local',
      },
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      provider: 'local',
    },
    query: { companyId: String(tenantB.company._id) },
    validated: { query: { companyId: String(tenantB.company._id) } },
  } as unknown as Request;

  const res = {
    locals: {} as Record<string, unknown>,
    set: (_name: string, _value: unknown) => res,
    setHeader: (name: string, value: unknown) => {
      setHeaderCalls.push({ name, value });
      return res;
    },
    json: () => {
      jsonCalled = true;
      return res;
    },
  } as unknown as Response;

  const nextError = await new Promise<unknown>(resolve => {
    authorizationController.getPolicy(req, res, (err?: unknown) => resolve(err));
  });

  assert.equal((nextError as { status?: number })?.status, 403);
  assert.equal(jsonCalled, false);
  assert.equal(res.locals.authzRevision, undefined);
  assert.equal(
    setHeaderCalls.some(call => call.name.toLowerCase() === AUTHZ_REVISION_HEADER.toLowerCase()),
    false,
    'X-Databi-Authz-Rev must never be set on a 403 getPolicy response'
  );
});

test('4. Base system roles cannot be renamed via updateCompanyRole and admin cannot be deleted', async () => {
  const { owner, org, company } = await createTenantOrg('Base Role Immutability');
  const ownerId = String(owner._id);
  const companyId = String(company._id);

  // Also test with a delegated manage_roles actor
  const { user: roleManager } = await createUserWithCustomRole(
    ownerId,
    companyId,
    'Delegated Role Manager',
    [{ resourceKey: 'organization', actionKey: 'manage_roles' }]
  );
  const roleManagerId = String(roleManager._id);

  const baseRoleKeys = ['admin', 'client', 'employee', 'analyst'] as const;
  const validPermissions = [{ resourceKey: 'report', actionKey: 'read' }];

  for (const actorId of [ownerId, roleManagerId]) {
    for (const baseKey of baseRoleKeys) {
      await assert.rejects(
        authorization.updateCompanyRole(actorId, companyId, baseKey, `Renamed ${baseKey}`, validPermissions),
        (err: { status?: number }) => err.status === 404,
        `Actor ${actorId} must not be able to rename/mutate base role ${baseKey}`
      );
    }

    await assert.rejects(
      authorization.deleteCompanyRole(actorId, companyId, 'admin'),
      (err: { status?: number }) => err.status === 403,
      `Actor ${actorId} must not be able to delete base role admin`
    );
  }

  const rolesAfter = await AuthorizationRole.find({
    organizationId: org._id,
    key: { $in: [...baseRoleKeys] },
    active: true,
  })
    .lean()
    .exec();
  assert.equal(rolesAfter.length, baseRoleKeys.length);
  const namesByKey = new Map(rolesAfter.map(r => [r.key, r.name]));
  assert.equal(namesByKey.get('admin'), 'Administrador');
  assert.equal(namesByKey.get('client'), 'Empresario');
  assert.equal(namesByKey.get('employee'), 'Empleado');
  assert.equal(namesByKey.get('analyst'), 'Analista');
});

test('5. updateDataViewerParameterBatch suppresses no-op clear on unset param and logs real writes', async () => {
  const { owner, company, dataDbName } = await createTenantOrg('VirtualParam NoOp');
  const companyId = String(company._id);

  const externalDb = await ExternalDb.create({
    name: 'VP Source',
    companyId: company._id,
    typeOfOrigin: 'quickbooks_desktop',
    endpointUrl: 'https://example.test/qb-vp',
    tables: [
      {
        name: 'Customers',
        params: [
          { name: 'Id', type: 'string', isKey: true },
          { name: 'Name', type: 'string' },
        ],
      },
    ],
  });
  const externalDbId = String(externalDb._id);

  const param = await VirtualParamModel.create({
    externalDbId,
    tableName: 'Customers',
    name: 'segment',
    parameterType: 'text',
    populationMethod: 'manual',
    status: 'running',
  });
  await ExternalDb.updateOne(
    { _id: externalDb._id, 'tables.name': 'Customers' },
    { $push: { 'tables.$.virtualParamIds': String(param._id) } }
  ).exec();

  const tenantConn = getTenantConnection(dataDbName);
  const registry = DynamicModelRegistry.getInstance();
  const collectionName = registry.getCollectionName('Customers', externalDbId);
  await tenantConn.collection(collectionName).insertOne({
    Id: 'cust-1',
    Name: 'Acme Corp',
  });

  const beforeCompany = await Company.findById(company._id).select('reportDataRevision').lean().exec();
  const initialRevision = beforeCompany?.reportDataRevision ?? 0;

  // Step A: Clearing an already-unset parameter must be a no-op (0 logs, no revision bump)
  const noopResult = await updateDataViewerParameterBatch(
    externalDbId,
    'Customers',
    String(param._id),
    { recordIds: ['cust-1'], value: null },
    'es',
    { actorId: String(owner._id) }
  );
  assert.equal(noopResult.updatedCount, 0);

  const {
    models: { LogEvent },
  } = await getCompanyLogModels(companyId);
  const logsAfterNoop = await LogEvent.find({ actionCode: 'data_record.updated' }).lean().exec();
  assert.equal(logsAfterNoop.length, 0, 'Clearing an unset virtual parameter must write 0 LogEvents');

  const companyAfterNoop = await Company.findById(company._id).select('reportDataRevision').lean().exec();
  assert.equal(
    companyAfterNoop?.reportDataRevision ?? 0,
    initialRevision,
    'Clearing an unset virtual parameter must not increment Company.reportDataRevision'
  );

  // Step B: Setting a real value writes 1 data_record.updated LogEvent and bumps reportDataRevision
  const writeResult = await updateDataViewerParameterBatch(
    externalDbId,
    'Customers',
    String(param._id),
    { recordIds: ['cust-1'], value: 'Enterprise' },
    'es',
    { actorId: String(owner._id) }
  );
  assert.equal(writeResult.updatedCount, 1);

  const logsAfterWrite = await LogEvent.find({ actionCode: 'data_record.updated' }).lean().exec();
  assert.equal(logsAfterWrite.length, 1, 'Setting a real value must write 1 data_record.updated LogEvent');
  assert.equal(logsAfterWrite[0]?.changes?.[0]?.after, 'Enterprise');

  const companyAfterWrite = await Company.findById(company._id).select('reportDataRevision').lean().exec();
  assert.equal(
    companyAfterWrite?.reportDataRevision ?? 0,
    initialRevision + 1,
    'Setting a real value must increment Company.reportDataRevision by 1'
  );
});

test('6. loginWithPassword logs auth.login.failed for passwordless user and auth.login.succeeded for verified local user', async () => {
  const { owner, company, dataDbName } = await createTenantOrg('Auth Login Logs');
  const companyId = String(company._id);

  // Passwordless user (e.g. Google-provisioned)
  const passwordlessUser = await createUser('Google Only User', {
    provider: 'google',
    passwordHash: undefined,
    emailVerified: true,
  });
  await AuthorizationAssignment.create({
    userId: passwordlessUser._id,
    companyId: company._id,
    roleKey: 'analyst',
    actorId: owner._id,
  });

  await assert.rejects(
    authService.loginWithPassword({
      email: passwordlessUser.email,
      password: 'any-password-123',
    }),
    (err: { status?: number }) => err.status === 401
  );

  // Verified local user with real bcrypt passwordHash
  const rawPassword = 'ValidPassword!2026';
  const passwordHash = await bcrypt.hash(rawPassword, 4);
  const localUser = await createUser('Verified Local User', {
    provider: 'local',
    passwordHash,
    emailVerified: true,
  });
  await AuthorizationAssignment.create({
    userId: localUser._id,
    companyId: company._id,
    roleKey: 'analyst',
    actorId: owner._id,
  });

  const loginRes = await authService.loginWithPassword({
    email: localUser.email,
    password: rawPassword,
  });
  assert.equal(loginRes.ok, true);
  assert.equal(loginRes.session.user.id, String(localUser._id));

  const {
    models: { LogEvent },
  } = await getCompanyLogModels(companyId);
  const failedLogs = await LogEvent.find({
    actionCode: 'auth.login.failed',
    'entity.id': String(passwordlessUser._id),
  })
    .lean()
    .exec();
  assert.equal(failedLogs.length, 1);
  assert.equal(failedLogs[0]?.result, 'failure');
  assert.equal(failedLogs[0]?.category, 'users');

  const succeededLogs = await LogEvent.find({
    actionCode: 'auth.login.succeeded',
    'entity.id': String(localUser._id),
  })
    .lean()
    .exec();
  assert.equal(succeededLogs.length, 1);
  assert.equal(succeededLogs[0]?.result, 'success');
  assert.equal(succeededLogs[0]?.category, 'users');
});
