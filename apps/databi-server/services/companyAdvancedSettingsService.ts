import mongoose from 'mongoose';
import { isDeepStrictEqual } from 'node:util';
import { itemTypes } from '@ikxvxn/databi-sharedtypes';
import type { SourceHomeCurrencyResponse, SourceHomeCurrencyUpdateInput } from '@ikxvxn/databi-sharedtypes';
import type { z } from 'zod';
import { Company } from '../models/companyModel.js';
import ExternalDb from '../models/externalDbModel.js';
import CompanyAdvancedSettingsModel from '../models/companyAdvancedSettingsModel.js';
import { companySchemas, currency } from '../schemas/company.js';
import { companyAdvancedSettingsSaveSchema } from '../schemas/companyAdvancedSettings.js';
import { getServerTexts } from '../i18n/index.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { runWithCompanyLogs } from './logService.js';
import { AppError } from '../utils/appError.js';
import { bumpCompanyReportDataRevision } from '../reports/reportExecutionCache.js';
import { sourceHomeCurrencySchemas } from '../schemas/sourceHomeCurrency.js';
import { getCompanyCurrencyForSource } from '../reports/currency.js';

type Source = { _id: mongoose.Types.ObjectId; name: string; homeCurrency?: unknown };
export type CompanyAdvancedSettingsInput = z.output<typeof companyAdvancedSettingsSaveSchema.body>;
export type CompanyAdvancedSettings = Omit<CompanyAdvancedSettingsInput, 'confirmMismatches' | 'consolidatedCustomer' | 'revision'> & {
  consolidatedCustomer?: boolean;
};

function legacySettings(): CompanyAdvancedSettings {
  return {
    dataSource: 'quickbooks_desktop',
    multiCurrency: true,
    currencies: ['CRC', 'USD'],
    baseCurrency: 'CRC',
    currencyLinks: [],
    enabledItemTypes: [...itemTypes],
  };
}

function detectedHomeCurrency(source: Source, lang?: string) {
  if (source.homeCurrency == null) return undefined;
  const parsed = currency.safeParse(source.homeCurrency);
  assertOrThrow(parsed.success, 422, getServerTexts(lang).ERR_COMPANY_ADVANCED_SETTINGS_SOURCE_CURRENCIES);
  return parsed.data;
}

function effectiveSourceHomeCurrency(source: Source, settings: CompanyAdvancedSettings, lang?: string) {
  return detectedHomeCurrency(source, lang) ?? getCompanyCurrencyForSource(settings, String(source._id))!.sourceHomeCurrency;
}

function sourceCurrencyResponse(source: Source, settings: CompanyAdvancedSettings, lang?: string) {
  const homeCurrency = detectedHomeCurrency(source, lang);
  return {
    id: String(source._id), name: source.name,
    ...(homeCurrency ? { homeCurrency } : {}),
    effectiveHomeCurrency: effectiveSourceHomeCurrency(source, settings, lang),
  };
}

async function assertCompany(companyId: string, lang?: string) {
  assertOrThrow(mongoose.isValidObjectId(companyId), 400, getServerTexts(lang).AUTHORIZATION_INVALID_INPUT);
  assertOrThrow(await Company.exists({ _id: companyId }), 404, getServerTexts(lang).ERR_COMPANY_NOT_FOUND);
}

export async function getEffectiveCompanyAdvancedSettings(
  companyId: string
): Promise<{ settings: CompanyAdvancedSettings; configured: boolean }> {
  await assertCompany(companyId);
  const record = await CompanyAdvancedSettingsModel.findOne({ companyId }).lean().exec();
  const settings = record
    ? ({ ...legacySettings(), ...(record.settings as Partial<CompanyAdvancedSettings>) } as CompanyAdvancedSettings)
    : legacySettings();
  const detected = await ExternalDb.find({ companyId, homeCurrency: { $exists: true, $ne: null } })
    .select('name homeCurrency').lean<Source[]>().exec();
  const detectedCurrencies = detected.map(source => ({ sourceId: String(source._id), currency: detectedHomeCurrency(source)! }));
  const detectedIds = new Set(detected.map(source => String(source._id)));
  return {
    settings: detected.length ? {
      ...settings,
      sourceHomeCurrencies: [
        ...(settings.sourceHomeCurrencies ?? []).filter(entry => !detectedIds.has(entry.sourceId.toLowerCase())),
        ...detectedCurrencies,
      ],
    } : settings,
    configured: Boolean(record || detected.length),
  };
}

export async function getCompanyAdvancedSettings(companyId: string, lang?: string) {
  const t = getServerTexts(lang);
  assertOrThrow(mongoose.isValidObjectId(companyId), 400, t.AUTHORIZATION_INVALID_INPUT);
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(async () => {
      const company = await Company.collection.findOne(
        { _id: new mongoose.Types.ObjectId(companyId) }, { session, projection: { advancedSettingsRevision: 1 } }
      );
      assertOrThrow(company, 404, t.ERR_COMPANY_NOT_FOUND);
      const record = await CompanyAdvancedSettingsModel.findOne({ companyId }).session(session).lean().exec();
      const sources = await ExternalDb.find({ companyId }).select('name homeCurrency').sort({ _id: 1 }).session(session).lean<Source[]>().exec();
      const settings = record ? record.settings as CompanyAdvancedSettings : legacySettings();
      return {
        settings,
        sources: sources.map(source => sourceCurrencyResponse(source, settings, lang)),
        revision: (company.advancedSettingsRevision as number | undefined) ?? 0,
      };
    }, { readConcern: { level: 'snapshot' } });
  } finally {
    await session.endSession();
  }
}

export async function saveCompanyAdvancedSettings(
  companyId: string,
  input: CompanyAdvancedSettingsInput,
  lang?: string,
  actorId?: string
): Promise<{ settings: CompanyAdvancedSettings; sources: { id: string; name: string; homeCurrency?: CompanyAdvancedSettings['baseCurrency']; effectiveHomeCurrency: CompanyAdvancedSettings['baseCurrency'] }[]; revision: number }> {
  const t = getServerTexts(lang);
  assertOrThrow(mongoose.isValidObjectId(companyId), 400, t.AUTHORIZATION_INVALID_INPUT);
  const parsed = companyAdvancedSettingsSaveSchema.body.safeParse(input);
  assertOrThrow(parsed.success, 400, t.ERR_COMPANY_ADVANCED_SETTINGS_INVALID);
  const { confirmMismatches, revision, sourceHomeCurrencies: suppliedDeclarations, ...inputSettings } = parsed.data;
  return runWithCompanyLogs(async (session, addEvent) => {
    const lockField = `__advancedSettingsLock_${new mongoose.Types.ObjectId().toHexString()}`;
    // Serializa las actualizaciones concurrentes de la configuración de esta empresa.
    const company = await Company.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(companyId), [lockField]: { $exists: false } },
      { $set: { [lockField]: true } },
      { session }
    );
    assertOrThrow(company.matchedCount, 404, t.ERR_COMPANY_NOT_FOUND);
    const lockedCompany = await Company.collection.findOne(
      { _id: new mongoose.Types.ObjectId(companyId) }, { session, projection: { advancedSettingsRevision: 1 } }
    );
    const currentRevision = (lockedCompany?.advancedSettingsRevision as number | undefined) ?? 0;
    if (revision !== currentRevision) {
      throw new AppError(t.ERR_COMPANY_ADVANCED_SETTINGS_STALE, 409, { code: 'COMPANY_ADVANCED_SETTINGS_STALE' });
    }
    const sources = await ExternalDb.find({ companyId }).select('name homeCurrency').sort({ _id: 1 }).session(session).lean<Source[]>().exec();
    const previous = await CompanyAdvancedSettingsModel.findOne({ companyId }).session(session).lean().exec();
    const oldSettings = previous?.settings ?? legacySettings();
    for (const source of sources) detectedHomeCurrency(source, lang);
    const normalizeDeclarations = (entries: CompanyAdvancedSettings['sourceHomeCurrencies']) => {
      if (entries === undefined) return [];
      if (!Array.isArray(entries) || !entries.every(entry => entry && typeof entry.sourceId === 'string')) return null;
      return entries.map(entry => [entry.sourceId.toLowerCase(), entry.currency].join(':')).sort();
    };
    assertOrThrow(
      suppliedDeclarations === undefined ||
        isDeepStrictEqual(normalizeDeclarations(suppliedDeclarations), normalizeDeclarations(oldSettings.sourceHomeCurrencies)),
      400, t.ERR_SOURCE_HOME_CURRENCIES_READ_ONLY
    );
    const settings: CompanyAdvancedSettings = {
      ...inputSettings,
      ...(oldSettings.sourceHomeCurrencies !== undefined ? { sourceHomeCurrencies: oldSettings.sourceHomeCurrencies } : {}),
    };
    assertOrThrow(
      confirmMismatches === true ||
        sources.every(source => effectiveSourceHomeCurrency(source, oldSettings, lang) === settings.baseCurrency),
      400,
      t.ERR_COMPANY_ADVANCED_SETTINGS_CONFIRM_MISMATCH
    );
    // Serialize against deletion or modification of each declared source.
    for (const source of sources) {
      const locked = await ExternalDb.collection.updateOne(
        { _id: source._id, companyId: new mongoose.Types.ObjectId(companyId), [lockField]: { $exists: false } },
        { $set: { [lockField]: true } },
        { session }
      );
      assertOrThrow(locked.matchedCount, 409, t.ERR_COMPANY_ADVANCED_SETTINGS_SOURCE_CURRENCIES);
      await ExternalDb.collection.updateOne(
        { _id: source._id },
        { $unset: { [lockField]: '' } },
        { session }
      );
    }
    const safePrevious = companySchemas.advancedSettings.body.safeParse(oldSettings);
    const sorted = (values: unknown[] | undefined) =>
      (values ?? []).map(value => JSON.stringify(value)).sort();
    const comparable = (field: keyof CompanyAdvancedSettings, value: unknown) => {
      if (field === 'currencies' || field === 'enabledItemTypes') {
        return Array.isArray(value) ? sorted(value) : value;
      }
      if (field === 'currencyLinks') {
        return Array.isArray(value) && value.every(link => link && typeof link === 'object')
          ? sorted(value.map(link => [link.from, link.to])) : value;
      }
      if (field === 'sourceHomeCurrencies') {
        if (value === undefined) return [];
        return Array.isArray(value) && value.every(source =>
          source && typeof source === 'object' && typeof source.sourceId === 'string'
        ) ? sorted(value.map(source => [source.sourceId.toLowerCase(), source.currency])) : value;
      }
      return value;
    };
    const fields: (keyof CompanyAdvancedSettings)[] = [
      'dataSource', 'multiCurrency', 'currencies', 'baseCurrency', 'currencyLinks',
      'consolidatedCustomer', 'enabledItemTypes', 'sourceHomeCurrencies',
    ];
    const changes = fields
      .filter(field => !isDeepStrictEqual(
        comparable(field, oldSettings[field]),
        comparable(field, settings[field])
      ))
      .map(field => field === 'sourceHomeCurrencies' || !safePrevious.success
        ? { id: field, field, after: true }
        : { id: field, field, before: safePrevious.data[field], after: settings[field] });
    const changed = !previous || changes.length > 0;
    if (changed) {
      await CompanyAdvancedSettingsModel.findOneAndUpdate(
        { companyId },
        { $set: { settings } },
        { upsert: true, new: true, session, runValidators: true }
      ).exec();
    }
    await Company.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(companyId) },
      { $unset: { [lockField]: '' }, ...(changed ? { $inc: { advancedSettingsRevision: 1 } } : {}) },
      { session }
    );
    if (changed) await bumpCompanyReportDataRevision(companyId, session);
    if (changes.length) addEvent({
      companyId,
      category: 'companies',
      actionCode: 'company_advanced_settings.updated',
      result: 'success',
      actor: actorId ? { type: 'user', id: actorId } : { type: 'system' },
      entity: { type: 'company_advanced_settings', id: companyId },
      changes,
    });
    return {
      settings: changed ? settings : previous!.settings as CompanyAdvancedSettings,
      revision: currentRevision + (changed ? 1 : 0),
      sources: sources.map(source => sourceCurrencyResponse(source, settings, lang)),
    };
  });
}

export async function getSourceHomeCurrency(companyId: string, sourceId: string, lang?: string): Promise<SourceHomeCurrencyResponse> {
  const t = getServerTexts(lang);
  assertOrThrow(mongoose.isValidObjectId(companyId) && mongoose.isValidObjectId(sourceId), 400, t.AUTHORIZATION_INVALID_INPUT);
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(async () => {
      const source = await ExternalDb.findOne({ _id: sourceId, companyId }).select('name homeCurrency').session(session).lean<Source | null>().exec();
      assertOrThrow(source, 404, t.ERR_EXTERNAL_DB_NOT_FOUND);
      const company = await Company.collection.findOne(
        { _id: new mongoose.Types.ObjectId(companyId) }, { session, projection: { advancedSettingsRevision: 1 } }
      );
      assertOrThrow(company, 404, t.ERR_COMPANY_NOT_FOUND);
      const record = await CompanyAdvancedSettingsModel.findOne({ companyId }).session(session).lean().exec();
      const settings = record?.settings ?? legacySettings();
      const detectedCurrency = detectedHomeCurrency(source, lang);
      return {
        currency: effectiveSourceHomeCurrency(source, settings, lang),
        baseCurrency: settings.baseCurrency,
        revision: (company.advancedSettingsRevision as number | undefined) ?? 0,
        detected: detectedCurrency !== undefined,
      };
    }, { readConcern: { level: 'snapshot' } });
  } finally {
    await session.endSession();
  }
}

export async function saveSourceHomeCurrency(
  companyId: string,
  sourceId: string,
  input: SourceHomeCurrencyUpdateInput,
  lang?: string,
  actorId?: string
): Promise<SourceHomeCurrencyResponse> {
  const t = getServerTexts(lang);
  assertOrThrow(mongoose.isValidObjectId(companyId) && mongoose.isValidObjectId(sourceId), 400, t.AUTHORIZATION_INVALID_INPUT);
  const parsed = sourceHomeCurrencySchemas.save.body.safeParse(input);
  assertOrThrow(parsed.success, 400, t.ERR_COMPANY_ADVANCED_SETTINGS_INVALID);
  return runWithCompanyLogs(async (session, addEvent) => {
    const lockField = `__advancedSettingsLock_${new mongoose.Types.ObjectId().toHexString()}`;
    const company = await Company.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(companyId), [lockField]: { $exists: false } },
      { $set: { [lockField]: true } }, { session }
    );
    assertOrThrow(company.matchedCount, 404, t.ERR_COMPANY_NOT_FOUND);
    const lockedCompany = await Company.collection.findOne(
      { _id: new mongoose.Types.ObjectId(companyId) }, { session, projection: { advancedSettingsRevision: 1 } }
    );
    const revision = (lockedCompany?.advancedSettingsRevision as number | undefined) ?? 0;
    if (parsed.data.revision !== revision) {
      throw new AppError(t.ERR_COMPANY_ADVANCED_SETTINGS_STALE, 409, { code: 'COMPANY_ADVANCED_SETTINGS_STALE' });
    }
    const source = await ExternalDb.findOne({ _id: sourceId, companyId }).session(session).lean<Source | null>().exec();
    assertOrThrow(source, 404, t.ERR_EXTERNAL_DB_NOT_FOUND);
    const locked = await ExternalDb.collection.updateOne(
      { _id: source._id, companyId: new mongoose.Types.ObjectId(companyId), [lockField]: { $exists: false } },
      { $set: { [lockField]: true } }, { session }
    );
    assertOrThrow(locked.matchedCount, 404, t.ERR_EXTERNAL_DB_NOT_FOUND);
    const record = await CompanyAdvancedSettingsModel.findOne({ companyId }).session(session).lean().exec();
    const settings = record?.settings ?? legacySettings();
    const detectedCurrency = detectedHomeCurrency(source, lang);
    if (detectedCurrency !== undefined) {
      if (detectedCurrency !== parsed.data.currency) {
        throw new AppError(t.ERR_SOURCE_HOME_CURRENCY_DETECTED, 409, { code: 'SOURCE_HOME_CURRENCY_DETECTED' });
      }
      await ExternalDb.collection.updateOne({ _id: source._id }, { $unset: { [lockField]: '' } }, { session });
      await Company.collection.updateOne({ _id: new mongoose.Types.ObjectId(companyId) }, { $unset: { [lockField]: '' } }, { session });
      return { currency: detectedCurrency, baseCurrency: settings.baseCurrency, revision, detected: true };
    }
    const entries = settings.sourceHomeCurrencies ?? [];
    const previous = entries.find(entry => entry.sourceId.toLowerCase() === sourceId.toLowerCase())?.currency;
    const changed = previous !== parsed.data.currency;
    assertOrThrow(
      !changed || parsed.data.currency === settings.baseCurrency || parsed.data.confirmMismatch === true,
      400, t.ERR_COMPANY_ADVANCED_SETTINGS_CONFIRM_MISMATCH
    );
    if (changed) {
      const updatedSettings = {
        ...settings,
        sourceHomeCurrencies: [
          ...entries.filter(entry => entry.sourceId.toLowerCase() !== sourceId.toLowerCase()),
          { sourceId: String(source._id), currency: parsed.data.currency },
        ],
      };
      await CompanyAdvancedSettingsModel.findOneAndUpdate(
        { companyId }, { $set: { settings: updatedSettings } },
        { upsert: true, session, runValidators: true }
      ).exec();
      addEvent({
        companyId, category: 'data_sources', actionCode: 'data_source.configuration.updated',
        result: 'success',
        actor: actorId ? { type: 'user', id: actorId } : { type: 'system' },
        entity: { type: 'data_source', id: String(source._id), label: source.name },
        changes: [{ id: 'homeCurrency', field: 'homeCurrency', before: previous ?? null, after: parsed.data.currency }],
      });
    }
    await ExternalDb.collection.updateOne({ _id: source._id }, { $unset: { [lockField]: '' } }, { session });
    await Company.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(companyId) },
      { $unset: { [lockField]: '' }, ...(changed ? { $inc: { advancedSettingsRevision: 1 } } : {}) },
      { session }
    );
    if (changed) await bumpCompanyReportDataRevision(companyId, session);
    return { currency: parsed.data.currency, baseCurrency: settings.baseCurrency, revision: revision + (changed ? 1 : 0), detected: false };
  });
}
