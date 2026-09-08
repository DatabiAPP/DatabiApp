import { Types } from 'mongoose';
import { Company } from '../models/companyModel.js';
import ExternalDb from '../models/externalDbModel.js';
import { getServerTexts } from '../i18n/index.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getTenantConnection } from '../utils/tenantConnection.js';
import { getReportCatalog, getReportStrategy } from '../reports/reportRegistry.js';
import type { ReportExecutionResult } from '../reports/reportTypes.js';
import type { IExternalDb } from '@ikxvxn/databi-sharedtypes';
import { User } from '../models/userModel.js';

export async function getAvailableReports() {
  return getReportCatalog();
}

async function resolveReportContext(externalDbId: string, lang?: string) {
  const t = getServerTexts(lang);
  assertOrThrow(Types.ObjectId.isValid(externalDbId), 400, t.ERR_EXTERNAL_DB_ID_INVALID);

  const externalDb = (await ExternalDb.findById(externalDbId).lean().exec()) as IExternalDb | null;
  assertOrThrow(externalDb, 404, t.REPORT_EXTERNAL_DB_NOT_FOUND);
  assertOrThrow(externalDb.companyId, 500, t.ERR_EXTERNAL_DB_COMPANY_MISMATCH);

  const companyId = String(externalDb.companyId);
  const company = await Company.findById(companyId).select('dataDbName').lean().exec();
  assertOrThrow(company, 404, t.ERR_COMPANY_NOT_FOUND);
  assertOrThrow(company.dataDbName, 500, t.ERR_COMPANY_NO_TENANT_DB);

  return {
    companyId,
    externalDb,
    tenantConnection: getTenantConnection(company.dataDbName),
    lang,
  };
}

export async function executeReport(
  reportKey: string,
  externalDbId: string,
  userId: string,
  filters: Record<string, unknown>,
  lang?: string
): Promise<ReportExecutionResult> {
  const strategy = getReportStrategy(reportKey, lang);
  const context = await resolveReportContext(externalDbId, lang);
  const companyId = context.companyId;
  const user = await User.findById(userId).select('companyIds').lean().exec();
  assertOrThrow(user, 401, getServerTexts(lang).AUTH_INVALID_TOKEN);
  assertOrThrow(
    user.companyIds?.some(ownedCompanyId => String(ownedCompanyId) === companyId),
    403,
    getServerTexts(lang).ERR_COMPANY_ACCESS_DENIED
  );
  const validatedFilters = strategy.validateFilters(filters, lang);

  return strategy.execute(validatedFilters, context);
}
