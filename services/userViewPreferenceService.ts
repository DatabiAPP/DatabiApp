import { Types } from 'mongoose';
import {
  UserViewPreference,
  type UserViewPreferenceType,
} from '../models/userViewPreferenceModel.js';
import type { ReportNumberFormat } from '../reports/reportNumberFormat.js';

interface PreferenceScope {
  userId: string;
  externalDbId: string;
  viewType: UserViewPreferenceType;
  viewKey: string;
}

type PreferenceInput = PreferenceScope & ({ hiddenColumnKeys: string[] } | { numberFormat: ReportNumberFormat });

function objectId(value: string) {
  return new Types.ObjectId(value);
}

function response(
  scope: Omit<PreferenceScope, 'userId'>,
  preference?: { hiddenColumnKeys: string[]; numberFormat?: ReportNumberFormat; updatedAt: Date } | null
) {
  return {
    viewType: scope.viewType,
    viewKey: scope.viewKey,
    hiddenColumnKeys: preference?.hiddenColumnKeys ?? [],
    ...(scope.viewType === 'report' ? { numberFormat: preference?.numberFormat ?? 'standard' } : {}),
    ...(preference?.updatedAt ? { updatedAt: preference.updatedAt.toISOString() } : {}),
  };
}

function scopeFilter(scope: PreferenceScope) {
  return {
    userId: objectId(scope.userId),
    externalDbId: objectId(scope.externalDbId),
    viewType: scope.viewType,
    viewKey: scope.viewKey,
  };
}

export async function getPreference(scope: PreferenceScope) {
  const preference = await UserViewPreference.findOne(scopeFilter(scope))
    .select('hiddenColumnKeys numberFormat updatedAt')
    .lean()
    .exec();

  return response(scope, preference);
}

export async function savePreference(input: PreferenceInput) {
  const update = 'hiddenColumnKeys' in input
    ? { hiddenColumnKeys: [...new Set(input.hiddenColumnKeys.map(key => key.trim()))] }
    : { numberFormat: input.numberFormat };
  const preference = await UserViewPreference.findOneAndUpdate(
    scopeFilter(input),
    { $set: update },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  )
    .select('hiddenColumnKeys numberFormat updatedAt')
    .lean()
    .exec();

  return response(input, preference);
}

export async function deletePreference(scope: PreferenceScope) {
  const filter = scopeFilter(scope);
  if (scope.viewType === 'report') {
    await UserViewPreference.updateOne(filter, { $set: { hiddenColumnKeys: [] } }).exec();
  } else {
    await UserViewPreference.deleteOne(filter).exec();
  }
}
