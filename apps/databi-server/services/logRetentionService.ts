import { Company } from '../models/companyModel.js';
import { getLogModels } from '../models/logEventModel.js';
import { defaultTenantDbName, getTenantConnection } from '../utils/tenantConnection.js';
import { addDays, addMonths } from './logService.js';
import { logger } from '../utils/logger.js';

const BATCH_SIZE = 200;
const MAX_BATCHES_PER_PASS = 100;

function closeOfUtcDay(now: Date) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

async function purgeCompany(companyId: string, dbName: string | undefined, now: Date) {
  const connection = getTenantConnection(dbName || defaultTenantDbName(companyId));
  const { LogEvent, LogRetention } = getLogModels(connection);
  const settings = await LogRetention.findOne({ companyId }).lean().exec();
  const detailCutoff = addDays(closeOfUtcDay(now), -(settings?.detailDays ?? 30));
  const eventCutoff = addMonths(closeOfUtcDay(now), -(settings?.eventMonths ?? 6));
  let detailsPurged = 0;
  let eventsPurged = 0;

  for (let batch = 0; batch < MAX_BATCHES_PER_PASS; batch += 1) {
    const expired = await LogEvent.find({ companyId, occurredAt: { $lt: eventCutoff } })
      .select('eventId').limit(BATCH_SIZE).lean().exec();
    if (expired.length === 0) break;
    const eventIds = expired.map(event => String(event.eventId));
    const deleted = await LogEvent.deleteMany({ companyId, eventId: { $in: eventIds } }).exec();
    eventsPurged += deleted.deletedCount;
  }

  for (let batch = 0; batch < MAX_BATCHES_PER_PASS; batch += 1) {
    const expiredRows = await LogEvent.find({
      companyId,
      category: 'advanced_activity',
      actionCode: 'data_record.detail_viewed',
      occurredAt: { $lt: detailCutoff, $gte: eventCutoff },
      $or: [{ 'entity.id': { $exists: true } }, { rowTable: { $exists: true } }],
    }).select('eventId').limit(BATCH_SIZE).lean().exec();
    if (expiredRows.length === 0) break;
    await LogEvent.collection.updateMany(
      { recordType: 'company_event', companyId, category: 'advanced_activity',
        actionCode: 'data_record.detail_viewed', eventId: { $in: expiredRows.map(event => event.eventId) } },
      { $unset: { 'entity.id': '', rowTable: '' } }
    );
  }

  for (let batch = 0; batch < MAX_BATCHES_PER_PASS; batch += 1) {
    const expiredDetails = await LogEvent.find({
      companyId,
      occurredAt: { $lt: detailCutoff, $gte: eventCutoff },
      $or: [{ changeCount: { $gt: 0 } }, { 'traces.0': { $exists: true } }],
      detailsDeletedAt: { $exists: false },
    }).select('eventId').limit(BATCH_SIZE).lean().exec();
    if (expiredDetails.length === 0) break;
    const eventIds = expiredDetails.map(event => String(event.eventId));
    const purged = await LogEvent.updateMany(
      { companyId, eventId: { $in: eventIds }, detailsPurgedAt: { $exists: false }, detailsDeletedAt: { $exists: false } },
      { $set: { detailsPurgedAt: now, detailsDeletedAt: now, changes: [] }, $unset: { traces: 1 } }
    ).exec();
    detailsPurged += purged.modifiedCount;
  }
  return { detailsPurged, eventsPurged };
}

export async function runLogRetention(now = new Date()) {
  const companies = await Company.find().select('_id dataDbName').lean().exec();
  let detailsPurged = 0;
  let eventsPurged = 0;
  let failedCompanies = 0;
  for (const company of companies) {
    const companyId = String(company._id);
    try {
      const result = await purgeCompany(companyId, company.dataDbName, now);
      detailsPurged += result.detailsPurged;
      eventsPurged += result.eventsPurged;
    } catch (error: unknown) {
      failedCompanies += 1;
      logger.error({
        event: 'logs.retention.company_failed',
        companyId,
        code: (error as { code?: string })?.code,
      });
    }
  }
  return {
    companiesProcessed: companies.length,
    failedCompanies,
    detailsPurged,
    eventsPurged,
    closedAt: closeOfUtcDay(now).toISOString(),
  };
}
