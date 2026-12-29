import { Types } from 'mongoose';
import type { ViewColumnLayout } from '@ikxvxn/databi-sharedtypes';
import {
  UserViewPreference,
  type UserViewPreferenceType,
} from '../models/userViewPreferenceModel.js';
import type { ReportAmountScale, ReportNumberFormat } from '../reports/reportNumberFormat.js';

interface PreferenceScope {
  userId: string;
  externalDbId: string;
  viewType: UserViewPreferenceType;
  viewKey: string;
}

type PreferenceInput = PreferenceScope & (ViewColumnLayout | { numberFormat: ReportNumberFormat } | { amountScale: ReportAmountScale });

function objectId(value: string) {
  return new Types.ObjectId(value);
}

function response(
  scope: Omit<PreferenceScope, 'userId'>,
  preference?: ViewColumnLayout & {
    columnVisibilityConfigured?: boolean;
    numberFormat?: ReportNumberFormat;
    amountScale?: ReportAmountScale;
    updatedAt: Date;
  } | null
) {
  return {
    viewType: scope.viewType,
    viewKey: scope.viewKey,
    hiddenColumnKeys: preference?.hiddenColumnKeys ?? [],
    ...(preference?.columnOrder ? { columnOrder: preference.columnOrder } : {}),
    hasColumnVisibilityPreference:
      preference?.columnVisibilityConfigured === true ||
      (preference?.hiddenColumnKeys.length ?? 0) > 0,
    ...(scope.viewType === 'report' ? {
      numberFormat: preference?.numberFormat ?? 'standard',
      amountScale: preference?.amountScale ?? 'units',
    } : {}),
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
    .select('hiddenColumnKeys columnOrder columnVisibilityConfigured numberFormat amountScale updatedAt')
    .lean()
    .exec();

  return response(scope, preference);
}

export async function savePreference(input: PreferenceInput) {
  const update = 'hiddenColumnKeys' in input
    ? {
        hiddenColumnKeys: [...new Set(input.hiddenColumnKeys.map(key => key.trim()))],
        ...(input.columnOrder ? { columnOrder: [...new Set(input.columnOrder.map(key => key.trim()))] } : {}),
        columnVisibilityConfigured: true,
      }
    : 'numberFormat' in input ? { numberFormat: input.numberFormat } : { amountScale: input.amountScale };
  const preference = await UserViewPreference.findOneAndUpdate(
    scopeFilter(input),
    { $set: update },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  )
    .select('hiddenColumnKeys columnOrder columnVisibilityConfigured numberFormat amountScale updatedAt')
    .lean()
    .exec();

  return response(input, preference);
}

export async function deletePreference(scope: PreferenceScope) {
  const filter = scopeFilter(scope);
  if (scope.viewType === 'report') {
    await UserViewPreference.updateOne(filter, {
      $set: { hiddenColumnKeys: [], columnVisibilityConfigured: false },
      $unset: { columnOrder: 1 },
    }).exec();
  } else {
    await UserViewPreference.deleteOne(filter).exec();
  }
}
