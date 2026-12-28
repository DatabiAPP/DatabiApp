import { z } from 'zod';
import { COSTA_RICAN_ID_NUMBER_PATTERN, itemTypes } from '@ikxvxn/databi-sharedtypes';
import { getServerTexts } from '../i18n/index.js';
import { objectIdSchema, textSchema } from './common.js';

const businessProfile = z.object({
  name: textSchema(200),
  companyType: z.enum(['fisica', 'juridica']),
  phone: z.string().trim().regex(/^\d{8}$/),
  idNumber: z.string().trim().regex(COSTA_RICAN_ID_NUMBER_PATTERN),
  economicActivity: textSchema(2000),
  geo: z.object({
    provinceId: z.number().int().positive(),
    cantonId: z.number().int().positive(),
    districtId: z.number().int().positive(),
  }),
});

const companyProfile = z.object({
  name: textSchema(200),
  business: businessProfile,
  activeCompanyId: objectIdSchema.optional(),
});

export const currency = z.enum(['CRC', 'USD', 'EUR']);
const advancedSettings = z.object({
  dataSource: z.literal('quickbooks_desktop'),
  multiCurrency: z.boolean(),
  currencies: z.array(currency).min(1).max(3),
  baseCurrency: currency,
  currencyLinks: z.array(z.strictObject({ from: currency, to: currency })).max(3),
  consolidatedCustomer: z.boolean().optional(),
  enabledItemTypes: z.array(z.enum(itemTypes)).max(itemTypes.length),
  sourceHomeCurrencies: z.array(z.strictObject({
    sourceId: objectIdSchema,
    currency,
  })).optional(),
  confirmMismatches: z.boolean().optional(),
}).strict().refine(value => {
  const allowedLinkTargets = value.multiCurrency ? value.currencies : [value.baseCurrency];
  return (
    value.currencies.includes(value.baseCurrency) &&
    new Set(value.currencies).size === value.currencies.length &&
    new Set(value.enabledItemTypes).size === value.enabledItemTypes.length &&
    new Set(value.currencyLinks.map(link => link.from)).size === value.currencyLinks.length &&
    value.currencyLinks.every(link =>
      link.from !== value.baseCurrency &&
      link.from !== link.to &&
      allowedLinkTargets.includes(link.to)
    ) &&
    new Set(value.sourceHomeCurrencies?.map(source => source.sourceId.toLowerCase())).size ===
      (value.sourceHomeCurrencies?.length ?? 0)
  );
}, { message: getServerTexts().ERR_COMPANY_ADVANCED_SETTINGS_INVALID });

export const companySchemas = {
  byId: { params: z.object({ id: objectIdSchema }) },
  byIds: { body: z.object({ ids: z.array(objectIdSchema).min(1).max(100) }) },
  create: { body: companyProfile },
  update: {
    params: z.object({ id: objectIdSchema }),
    body: z.object({ name: textSchema(200) }),
  },
  updateProfile: {
    params: z.object({ id: objectIdSchema }),
    body: companyProfile,
  },
  advancedSettings: {
    params: z.object({ id: objectIdSchema }),
    body: advancedSettings,
  },
  byCompanyId: { params: z.object({ companyId: objectIdSchema }) },
  addBusiness: {
    params: z.object({ companyId: objectIdSchema }),
    body: z.object({ name: textSchema(200) }),
  },
  removeBusiness: {
    params: z.object({ companyId: objectIdSchema, businessId: objectIdSchema }),
  },
};