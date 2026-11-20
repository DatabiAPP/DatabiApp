import { Types } from 'mongoose';
import {
  UserViewPreference,
  type UserViewPreferenceType,
} from '../models/userViewPreferenceModel.js';

interface PreferenceScope {
  userId: string;
  externalDbId: string;
  viewType: UserViewPreferenceType;
  viewKey: string;
}

interface PreferenceInput extends PreferenceScope {
  hiddenColumnKeys: string[];
}

function objectId(value: string) {
  return new Types.ObjectId(value);
}

function response(
  scope: Omit<PreferenceScope, 'userId'>,
  hiddenColumnKeys: string[],
  updatedAt?: Date
) {
  return {
    viewType: scope.viewType,
    viewKey: scope.viewKey,
    hiddenColumnKeys,
    ...(updatedAt ? { updatedAt: updatedAt.toISOString() } : {}),
  };
}

export async function getPreference(scope: PreferenceScope) {
  const preference = await UserViewPreference.findOne({
    userId: objectId(scope.userId),
    externalDbId: objectId(scope.externalDbId),
    viewType: scope.viewType,
    viewKey: scope.viewKey,
  })
    .select('hiddenColumnKeys updatedAt')
    .lean()
    .exec();

  return response(scope, preference?.hiddenColumnKeys ?? [], preference?.updatedAt);
}

export async function savePreference(input: PreferenceInput) {
  const hiddenColumnKeys = [...new Set(input.hiddenColumnKeys.map(key => key.trim()))];
  const preference = await UserViewPreference.findOneAndUpdate(
    {
      userId: objectId(input.userId),
      externalDbId: objectId(input.externalDbId),
      viewType: input.viewType,
      viewKey: input.viewKey,
    },
    { $set: { hiddenColumnKeys } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  )
    .select('hiddenColumnKeys updatedAt')
    .lean()
    .exec();

  return response(input, preference.hiddenColumnKeys, preference.updatedAt);
}

export async function deletePreference(scope: PreferenceScope) {
  await UserViewPreference.deleteOne({
    userId: objectId(scope.userId),
    externalDbId: objectId(scope.externalDbId),
    viewType: scope.viewType,
    viewKey: scope.viewKey,
  }).exec();
}
