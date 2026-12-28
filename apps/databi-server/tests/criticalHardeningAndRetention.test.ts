import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { randomBytes } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import type { Response } from 'express';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

process.env.SESSION_SECRET ??= randomBytes(32).toString('hex');
process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);

const replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
process.env.TENANT_CLUSTER_URI = replicaSet.getUri();
await mongoose.connect(replicaSet.getUri(), { dbName: 'critical_hardening_retention' });

const { AuthorizationAssignment, AuthorizationAssignmentAudit } = await import(
  '../models/authorizationModels.js'
);
const { Company } = await import('../models/companyModel.js');
const { Organization } = await import('../models/organizationModel.js');
const { ReportTemplate } = await import('../models/reportTemplateModel.js');
const { User } = await import('../models/userModel.js');
const { MultiDbManager } = await import('../utils/multiDbManager.js');
const {
  bumpOrganizationAuthzRevision,
  resolveOrganizationRevisionForActor,
} = await import('../utils/authzRevisionHeader.js');
const authorization = await import('../services/authorizationService.js');
const companyService = await import('../services/companyService.js');
const logQueryService = await import('../services/logQueryService.js');
const { getCompanyLogModels } = await import('../services/logService.js');
const reportTemplateService = await import('../services/reportTemplateService.js');
const { buildSearchFilter } = await import('../services/tableDataService.js');
const userService = await import('../services/userService.js');
const {
  InMemoryReportExecutionCacheStore,
  REPORT_DATA_REVISION_HEADER,
  attachReportRevisionHeader,
  bumpCompanyReportDataRevision,
} = await import('../reports/reportExecutionCache.js');

let emailSeq = 0;
async function createUser(
  label: string,
  extra: Partial<{
    organizationId: mongoose.Types.ObjectId;
    companyIds: mongoose.Types.ObjectId[];
  }> = {}
) {
  emailSeq += 1;
  return User.create({
    name: label,
    email: `critical-${emailSeq}-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}@example.test`,
    passwordHash: 'test',
    provider: 'local',
    emailVerified: true,
    companyIds: extra.companyIds ?? [],
    ...(extra.organizationId ? { organizationId: extra.organizationId } : {}),
  });
}

async function createTenantOrg(name: string) {
  const owner = await createUser(`${name} Owner`);
  const org = await Organization.create({ name, ownerUserId: owner._id });
  await User.updateOne({ _id: owner._id }, { $set: { organizationId: org._id } }).exec();
  const company = await Company.create({ name: `${name} Co`, organizationId: org._id });
  await authorization.getPolicyResponse(String(company._id));
  await AuthorizationAssignment.create({
    userId: owner._id,
    companyId: company._id,
    roleKey: 'admin',
    actorId: owner._id,
  });
  return { owner, org, company };
}

after(async () => {
  await MultiDbManager.getInstance().closeAll();
  await mongoose.disconnect();
  await replicaSet.stop();
});

test('1. resolveOrganizationRevisionForActor blocks cross-tenant X-Databi-Authz-Rev oracle', async () => {
  const tenantA = await createTenantOrg('Oracle Org A');
  const tenantB = await createTenantOrg('Oracle Org B');
  const userA = await createUser('User A', {
    organizationId: tenantA.org._id as mongoose.Types.ObjectId,
  });
  const unorgedUser = await createUser('Unorged Prober');

  const orgARev = await bumpOrganizationAuthzRevision(tenantA.org._id as mongoose.Types.ObjectId);
  await bumpOrganizationAuthzRevision(tenantB.org._id as mongoose.Types.ObjectId);
  await bumpOrganizationAuthzRevision(tenantB.org._id as mongoose.Types.ObjectId);
  const orgBRev = await bumpOrganizationAuthzRevision(tenantB.org._id as mongoose.Types.ObjectId);
  assert.notEqual(orgARev, orgBRev);

  const probedByUserA = await resolveOrganizationRevisionForActor({
    userId: String(userA._id),
    companyId: String(tenantB.company._id),
  });
  assert.ok(probedByUserA, 'User A should fall back to Org A revision');
  assert.equal(probedByUserA.organizationId, String(tenantA.org._id));
  assert.equal(probedByUserA.revision, orgARev);
  assert.equal(probedByUserA.formatted, `${tenantA.org._id}:${orgARev}`);

  const probedByUnorged = await resolveOrganizationRevisionForActor({
    userId: String(unorgedUser._id),
    companyId: String(tenantB.company._id),
  });
  assert.equal(probedByUnorged, null, 'Un-orged user without access to Org B must get null');
});

test('2. canActorReachCompanyAction blocks cross-org excludeCompanyId probes', async () => {
  const tenantA = await createTenantOrg('Probe Org A');
  const tenantB = await createTenantOrg('Probe Org B');

  const crossOrg = await authorization.canActorReachCompanyAction(
    String(tenantA.owner._id),
    String(tenantA.org._id),
    String(tenantB.company._id),
    'assign'
  );
  assert.equal(crossOrg, false);

  const ownOrg = await authorization.canActorReachCompanyAction(
    String(tenantA.owner._id),
    String(tenantA.org._id),
    String(tenantA.company._id),
    'assign'
  );
  assert.equal(ownOrg, true);
});

test('3a. revoking last company assignment retains exclusive user in organization and allows re-assignment', async () => {
  const tenantA = await createTenantOrg('Retention Org A');
  const legacyUser = await createUser('Legacy Exclusive');
  await AuthorizationAssignment.create({
    userId: legacyUser._id,
    companyId: tenantA.company._id,
    roleKey: 'analyst',
    actorId: tenantA.owner._id,
  });

  await authorization.removeCompanyAssignment(
    String(tenantA.owner._id),
    String(tenantA.company._id),
    String(legacyUser._id)
  );

  const refreshed = await User.findById(legacyUser._id)
    .select('organizationId')
    .lean<{ organizationId?: mongoose.Types.ObjectId } | null>()
    .exec();
  assert.equal(String(refreshed?.organizationId), String(tenantA.org._id));

  const scope = await authorization.resolveManagedUsersScope(
    String(tenantA.owner._id),
    String(tenantA.company._id)
  );
  const listed = await userService.listManagedUsers(undefined, 1, 50, undefined, scope);
  assert.ok(
    listed.data.some(u => String(u._id) === String(legacyUser._id)),
    'Revoked exclusive user must remain visible in managed users scope'
  );

  await authorization.assignCompanyUsers(
    String(tenantA.owner._id),
    String(tenantA.company._id),
    [String(legacyUser._id)],
    'analyst'
  );
  const reassigned = await AuthorizationAssignment.exists({
    userId: legacyUser._id,
    companyId: tenantA.company._id,
    roleKey: 'analyst',
  });
  assert.ok(reassigned, 'Retained user must be re-assignable');
});

test('3b. multi-org isolation blocks leaking active Org B user and never claims foreign Organization.ownerUserId', async () => {
  const tenantA = await createTenantOrg('Isolation Org A');
  const tenantB = await createTenantOrg('Isolation Org B');

  const unorgedOrgBUser = await createUser('Unorged OrgB Active', {
    companyIds: [tenantA.company._id as mongoose.Types.ObjectId],
  });
  await AuthorizationAssignment.create({
    userId: unorgedOrgBUser._id,
    companyId: tenantB.company._id,
    roleKey: 'analyst',
    actorId: tenantB.owner._id,
  });
  await AuthorizationAssignmentAudit.create({
    actorId: tenantA.owner._id,
    targetUserId: unorgedOrgBUser._id,
    companyId: tenantA.company._id,
    action: 'revoke',
    oldRoleKey: 'analyst',
  });

  const scopeA = await authorization.resolveManagedUsersScope(
    String(tenantA.owner._id),
    String(tenantA.company._id)
  );
  assert.ok(!scopeA.assignedUserIds.includes(String(unorgedOrgBUser._id)));
  const listedA = await userService.listManagedUsers(undefined, 1, 50, undefined, scopeA);
  assert.ok(
    listedA.data.some(u => String(u._id) === String(tenantA.owner._id)),
    'Org A owner must be present in Org A managed users scope'
  );
  assert.ok(
    !listedA.data.some(u => String(u._id) === String(unorgedOrgBUser._id)),
    'Un-orged user active in Org B must never leak into Org A via stale audit or legacy companyIds'
  );

  const foreignOwner = await createUser('Unorged Foreign Owner');
  const foreignOrg = await Organization.create({
    name: 'Foreign Owned Org',
    ownerUserId: foreignOwner._id,
  });
  assert.ok(foreignOrg._id);

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await authorization.ensureUsersOrganizationIfExclusive(
        [foreignOwner._id as mongoose.Types.ObjectId],
        String(tenantA.org._id),
        [tenantA.company._id as mongoose.Types.ObjectId],
        session
      );
    });
  } finally {
    await session.endSession();
  }

  const refreshedForeignOwner = await User.findById(foreignOwner._id)
    .select('organizationId')
    .lean<{ organizationId?: mongoose.Types.ObjectId } | null>()
    .exec();
  assert.equal(
    refreshedForeignOwner?.organizationId,
    undefined,
    'ensureUsersOrganizationIfExclusive must never claim a foreign Organization.ownerUserId'
  );
});

test('3c. deleteCompany preserves organizationId for exclusive un-orged members before removing assignments', async () => {
  const tenantA = await createTenantOrg('DeleteCo Org A');
  const tenantB = await createTenantOrg('DeleteCo Org B');
  const extraCompanyA = await Company.create({
    name: 'DeleteCo Org A Target',
    organizationId: tenantA.org._id,
  });

  const exclusiveUnorged = await createUser('DeleteCo Exclusive');
  const sharedUnorged = await createUser('DeleteCo Shared');

  await AuthorizationAssignment.create([
    {
      userId: exclusiveUnorged._id,
      companyId: extraCompanyA._id,
      roleKey: 'analyst',
      actorId: tenantA.owner._id,
    },
    {
      userId: sharedUnorged._id,
      companyId: extraCompanyA._id,
      roleKey: 'analyst',
      actorId: tenantA.owner._id,
    },
    {
      userId: sharedUnorged._id,
      companyId: tenantB.company._id,
      roleKey: 'analyst',
      actorId: tenantB.owner._id,
    },
  ]);

  await companyService.deleteCompany(String(extraCompanyA._id), String(tenantA.owner._id));

  const [refreshedExclusive, refreshedShared, remainingAssignments] = await Promise.all([
    User.findById(exclusiveUnorged._id)
      .select('organizationId')
      .lean<{ organizationId?: mongoose.Types.ObjectId } | null>()
      .exec(),
    User.findById(sharedUnorged._id)
      .select('organizationId')
      .lean<{ organizationId?: mongoose.Types.ObjectId } | null>()
      .exec(),
    AuthorizationAssignment.countDocuments({ companyId: extraCompanyA._id }),
  ]);

  assert.equal(remainingAssignments, 0);
  assert.equal(
    String(refreshedExclusive?.organizationId),
    String(tenantA.org._id),
    'Exclusive un-orged member must have organizationId preserved on company deletion'
  );
  assert.equal(
    refreshedShared?.organizationId,
    undefined,
    'User with active assignment in foreign org must not be claimed on company deletion'
  );
});

test('4. concurrent confirmLogRestore with same previewId succeeds once and rejects replay with 409', async () => {
  const tenant = await createTenantOrg('Restore Replay Org');
  const targetUser = await createUser('Restore Target', {
    organizationId: tenant.org._id as mongoose.Types.ObjectId,
  });

  await authorization.assignCompanyUsers(
    String(tenant.owner._id),
    String(tenant.company._id),
    [String(targetUser._id)],
    'analyst'
  );

  const { models } = await getCompanyLogModels(String(tenant.company._id));
  let assignEvent = await models.LogEvent.findOne({
    companyId: String(tenant.company._id),
    category: 'users',
    actionCode: 'company_membership.assign',
    'entity.id': String(targetUser._id),
  })
    .lean()
    .exec();
  for (let attempt = 0; !assignEvent && attempt < 40; attempt += 1) {
    await delay(25);
    assignEvent = await models.LogEvent.findOne({
      companyId: String(tenant.company._id),
      category: 'users',
      actionCode: 'company_membership.assign',
      'entity.id': String(targetUser._id),
    })
      .lean()
      .exec();
  }
  assert.ok(assignEvent?.eventId, 'Expected membership assign log event');

  const preview = await logQueryService.previewLogRestore({
    companyId: String(tenant.company._id),
    actorId: String(tenant.owner._id),
    eventId: assignEvent.eventId,
  });
  assert.equal(preview.eligibleCount, 1);

  const results = await Promise.allSettled([
    logQueryService.confirmLogRestore({
      companyId: String(tenant.company._id),
      actorId: String(tenant.owner._id),
      eventId: assignEvent.eventId,
      previewId: preview.previewId,
      mode: 'single',
    }),
    logQueryService.confirmLogRestore({
      companyId: String(tenant.company._id),
      actorId: String(tenant.owner._id),
      eventId: assignEvent.eventId,
      previewId: preview.previewId,
      mode: 'single',
    }),
  ]);

  const fulfilled = results.filter(r => r.status === 'fulfilled');
  const rejected = results.filter(
    (r): r is PromiseRejectedResult => r.status === 'rejected'
  );

  assert.equal(fulfilled.length, 1, 'Exactly one concurrent confirmLogRestore must succeed');
  assert.equal(rejected.length, 1, 'Exactly one concurrent confirmLogRestore must fail');
  assert.equal((rejected[0].reason as { status?: number })?.status, 409);

  assert.equal(
    await AuthorizationAssignment.exists({
      userId: targetUser._id,
      companyId: tenant.company._id,
    }),
    null,
    'Restored assign event must revoke the assignment'
  );

  await delay(50);
  const restoreEventCount = await models.LogEvent.countDocuments({
    companyId: String(tenant.company._id),
    relatedEventId: assignEvent.eventId,
  });
  assert.equal(restoreEventCount, 1, 'Restore must only be recorded once');
});

test('5. buildSearchFilter returns {} for whitespace-only search without undefined in $or', () => {
  const stringOnly = buildSearchFilter('   ', [
    { name: 'Name', type: 'string', isKey: false },
  ]);
  assert.deepEqual(stringOnly, {});

  const mixedTypes = buildSearchFilter(' \t \n ', [
    { name: 'Name', type: 'string', isKey: false },
    { name: 'Notes', type: 'text', isKey: false },
    { name: 'Amount', type: 'number', isKey: false },
    { name: 'CreatedAt', type: 'date', isKey: false },
  ]);
  assert.deepEqual(mixedTypes, {});
});

test('6. reportExecutionCache skips objects whose __approxBytes exceeds maxEntryBytes even with tiny enumerable keys', () => {
  const store = new InMemoryReportExecutionCacheStore({
    ttlMs: 10_000,
    maxEntries: 10,
    maxEntryBytes: 500,
    maxTotalBytes: 2_000,
  });

  const closureHeavyMetadata: { lookup: (id: string) => string } = {
    lookup: (id: string) => id,
  };
  Object.defineProperty(closureHeavyMetadata, '__approxBytes', {
    value: 1_200,
    enumerable: false,
  });

  store.set('cust-meta-oversized', closureHeavyMetadata, { companyId: 'company-1' });
  assert.equal(store.get('cust-meta-oversized'), undefined);
  assert.equal(store.getStats().entries, 0);
  assert.equal(store.getStats().oversizedSkips, 1);

  const withinBudget: { lookup: (id: string) => string } = {
    lookup: (id: string) => id,
  };
  Object.defineProperty(withinBudget, '__approxBytes', {
    value: 200,
    enumerable: false,
  });

  store.set('cust-meta-ok', withinBudget, { companyId: 'company-1' });
  assert.equal(store.get('cust-meta-ok'), withinBudget);
  assert.ok(store.getStats().totalBytes >= 200);
});

test('7. reportTemplateService.deleteTemplate succeeds when its ExternalDb was already deleted', async () => {
  const tenant = await createTenantOrg('Orphan Template Org');
  const deletedExternalDbId = new mongoose.Types.ObjectId();

  const template = await ReportTemplate.create({
    companyId: tenant.company._id,
    name: 'Orphaned Report Template',
    module: 'sales',
    reportKey: 'customer-list',
    externalDbId: deletedExternalDbId,
    filters: {},
    createdBy: tenant.owner._id,
  });

  await reportTemplateService.deleteTemplate(
    String(template._id),
    String(tenant.company._id),
    String(tenant.owner._id)
  );

  assert.equal(await ReportTemplate.exists({ _id: template._id }), null);
});

test('8. attachReportRevisionHeader emits <companyId>:<rev> reflecting bumpCompanyReportDataRevision', async () => {
  const tenant = await createTenantOrg('Report Rev Header Org');
  const companyId = String(tenant.company._id);

  const createMockResponse = () => {
    const headers = new Map<string, string>();
    const res = {
      locals: {} as Record<string, unknown>,
      setHeader(name: string, value: string) {
        headers.set(name, String(value));
      },
    } as unknown as Response;
    return { res, headers };
  };

  const initial = createMockResponse();
  const initialFormatted = await attachReportRevisionHeader(initial.res, companyId);
  assert.equal(initialFormatted, `${companyId}:0`);
  assert.equal(initial.headers.get(REPORT_DATA_REVISION_HEADER), `${companyId}:0`);
  assert.equal(initial.res.locals.reportDataRevision, `${companyId}:0`);

  const rev1 = await bumpCompanyReportDataRevision(companyId);
  assert.equal(rev1, 1);

  const afterFirstBump = createMockResponse();
  const firstFormatted = await attachReportRevisionHeader(afterFirstBump.res, companyId);
  assert.equal(firstFormatted, `${companyId}:1`);
  assert.equal(afterFirstBump.headers.get(REPORT_DATA_REVISION_HEADER), `${companyId}:1`);
  assert.equal(afterFirstBump.res.locals.reportDataRevision, `${companyId}:1`);

  const rev2 = await bumpCompanyReportDataRevision(companyId);
  assert.equal(rev2, 2);

  const afterSecondBump = createMockResponse();
  const secondFormatted = await attachReportRevisionHeader(afterSecondBump.res, companyId);
  assert.equal(secondFormatted, `${companyId}:2`);
  assert.equal(afterSecondBump.headers.get(REPORT_DATA_REVISION_HEADER), `${companyId}:2`);
});
