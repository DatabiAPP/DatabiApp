import type { Country } from '@ikxvxn/databi-sharedtypes';
import CountryModel from '../models/countryModel.js';

export async function listActiveCountries(): Promise<Country[]> {
  return CountryModel.find({ active: true })
    .select('code name active sortOrder')
    .sort({ sortOrder: 1, name: 1 })
    .lean<Country[]>()
    .exec();
}

export async function listActiveCountryCodes(): Promise<string[]> {
  const countries = await CountryModel.find({ active: true })
    .select('code')
    .sort({ sortOrder: 1, code: 1 })
    .lean<{ code: string }[]>()
    .exec();
  return countries.map(country => country.code);
}

export async function isActiveCountryCode(code: unknown): Promise<boolean> {
  if (typeof code !== 'string') return false;
  const match = await CountryModel.exists({
    code: code.trim().toUpperCase(),
    active: true,
  });
  return match !== null;
}
