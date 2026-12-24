import mongoose from 'mongoose';
import type { PlatformCapability } from '../models/authorizationModels.js';
import { Company } from '../models/companyModel.js';
import CompanyRequiredParameter from '../models/companyRequiredParameterModel.js';
import {
  getTableAliasEntry,
  TypeOfOriginEnum,
  type CompanySummary,
} from '@ikxvxn/databi-sharedtypes';
import { getPlatformCapabilities } from './authorizationService.js';
import { companyAuthorizationFacade } from './companyAuthorizationFacade.js';
import { getServerTexts } from '../i18n/index.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { recordCommittedCompanyLog } from './logService.js';
import {
  getSelectableRequiredParameterNames,
  isQuickBooksDesktopTable,
  REQUIRED_PARAMETER_PROVIDER,
} from '../utils/requiredParameterUtils.js';

export interface CompanyRequiredParameterConfigResponse {
  companyId: string;
  provider: typeof REQUIRED_PARAMETER_PROVIDER;
  tableName: string;
  parameterNames: string[];
  unsupportedParameterNames: string[];
  updatedAt: string | null;
  updatedBy: string | null;
}

export async function authorizeCompanyAdminOrPlatformCapability(
  actorId: string,
  companyId: string,
  capability: PlatformCapability,
  lang?: string
): Promise<{ companyId: string }> {
  const capabilities = await getPlatformCapabilities(actorId);
  if (capabilities.includes(capability)) return { companyId };

  return companyAuthorizationFacade.authorize({
    actorId,
    target: { kind: 'company', companyId },
    requirement: {
      kind: 'one',
      permission: { resource: 'company_settings', action: 'manage' },
    },
    lang,
  });
}

function serializeConfig(
  config: {
    companyId: unknown;
    provider: typeof REQUIRED_PARAMETER_PROVIDER;
    tableName: string;
    parameterNames: string[];
    updatedAt?: Date;
    updatedBy?: unknown;
  }
): CompanyRequiredParameterConfigResponse {
  const selectableNames = new Set(getSelectableRequiredParameterNames(config.tableName));
  return {
    companyId: String(config.companyId),
    provider: config.provider,
    tableName: config.tableName,
    parameterNames: config.parameterNames,
    unsupportedParameterNames: config.parameterNames.filter(name => !selectableNames.has(name)),
    updatedAt: config.updatedAt?.toISOString() ?? null,
    updatedBy: config.updatedBy ? String(config.updatedBy) : null,
  };
}

function validateIds(companyId: string, actorId?: string, lang?: string) {
  const t = getServerTexts(lang);
  assertOrThrow(mongoose.isValidObjectId(companyId), 400, t.AUTHORIZATION_INVALID_INPUT);
  if (actorId !== undefined) {
    assertOrThrow(mongoose.isValidObjectId(actorId), 401, t.AUTH_SESSION_REQUIRED);
  }
}

async function assertCompanyExists(companyId: string, lang?: string) {
  const exists = await Company.exists({ _id: companyId });
  assertOrThrow(exists, 404, getServerTexts(lang).ERR_COMPANY_NOT_FOUND);
}

export async function listRequiredParameterCompanies(): Promise<CompanySummary[]> {
  const companies = await Company.find({})
    .select('name')
    .sort({ name: 1 })
    .lean()
    .exec();
  return companies.map(company => ({
    id: String(company._id),
    name: company.name,
  }));
}

export async function getCompanyRequiredParameterConfigs(
  companyId: string,
  lang?: string
): Promise<CompanyRequiredParameterConfigResponse[]> {
  validateIds(companyId, undefined, lang);
  await assertCompanyExists(companyId, lang);
  const configs = await CompanyRequiredParameter.find({
    companyId,
    provider: REQUIRED_PARAMETER_PROVIDER,
  })
    .sort({ tableName: 1 })
    .lean()
    .exec();
  return configs.map(serializeConfig);
}

export async function saveCompanyRequiredParameters(
  actorId: string,
  companyId: string,
  tableName: string,
  parameterNames: string[],
  lang?: string
): Promise<CompanyRequiredParameterConfigResponse> {
  const t = getServerTexts(lang);
  validateIds(companyId, actorId, lang);
  await assertCompanyExists(companyId, lang);

  assertOrThrow(isQuickBooksDesktopTable(tableName), 400, t.ERR_REQUIRED_PARAMETERS_INVALID_TABLE);
  const selectableNames = getSelectableRequiredParameterNames(tableName);
  assertOrThrow(
    new Set(parameterNames).size === parameterNames.length &&
      parameterNames.every(name => selectableNames.includes(name)),
    400,
    t.ERR_REQUIRED_PARAMETERS_INVALID_NAMES
  );

  const now = new Date();
  const selected = new Set(parameterNames);
  const orderedNames = selectableNames.filter(name => selected.has(name));
  const previous = await CompanyRequiredParameter.findOneAndUpdate(
    { companyId, provider: REQUIRED_PARAMETER_PROVIDER, tableName },
    {
      $set: { parameterNames: orderedNames, updatedAt: now, updatedBy: actorId },
      $setOnInsert: { companyId, provider: REQUIRED_PARAMETER_PROVIDER, tableName },
    },
    { new: false, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  )
    .lean()
    .exec();
  const previousNames = previous?.parameterNames ?? [];
  if (
    previousNames.length !== orderedNames.length ||
    previousNames.some(name => !selected.has(name))
  ) {
    await recordCommittedCompanyLog({
      companyId,
      category: 'parameters',
      actionCode: 'company_required_parameters.updated',
      result: 'success',
      actor: { type: 'user', id: actorId },
      entity: { type: 'company_required_parameters', id: companyId },
      context: {
        table: getTableAliasEntry(TypeOfOriginEnum.quickbooks_desktop, tableName)?.alias ?? tableName,
      },
      changes: [{
        id: 'parameterNames',
        field: 'parameterNames',
        before: previousNames.map(name => selectableNames.includes(name) ? name : null),
        after: orderedNames,
      }],
    });
  }
  return serializeConfig({
    companyId,
    provider: REQUIRED_PARAMETER_PROVIDER,
    tableName,
    parameterNames: orderedNames,
    updatedAt: now,
    updatedBy: actorId,
  });
}

export async function getRequiredParameterNamesForTable(
  companyId: string,
  tableName: string
): Promise<string[]> {
  if (!mongoose.isValidObjectId(companyId)) return [];
  const config = await CompanyRequiredParameter.findOne({
    companyId,
    provider: REQUIRED_PARAMETER_PROVIDER,
    tableName,
  })
    .select('parameterNames')
    .lean()
    .exec();
  if (!config) return [];

  const selectableNames = new Set(getSelectableRequiredParameterNames(tableName));
  return config.parameterNames.filter(name => selectableNames.has(name));
}
